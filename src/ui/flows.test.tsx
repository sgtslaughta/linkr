import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear, get } from 'idb-keyval'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { emptyCollection } from '../model/types'
import { serializeCollection } from '../model/yaml'
import { idbAdapter } from '../storage/local'
import { useLibrary } from '../store/library'
import { getActive, listSources, saveSource, setActive } from '../storage/sources'
import { resolveConflicts, getPendingConflicts } from '../storage/sync'

vi.mock('../storage/sync', async (orig) => ({
  ...(await orig<typeof import('../storage/sync')>()),
  resolveConflicts: vi.fn(async () => {}),
  getPendingConflicts: vi.fn(() => []),
}))

const TOKEN = 'ghp_secretTOKEN123'
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const welcome = () => screen.findByRole('dialog', { name: 'Welcome to Linkr' })

beforeEach(async () => {
  await clear()
  act(() => {
    useLibrary.getState().load(emptyCollection())
    useLibrary.getState().setStatus('idle')
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** An active browser-storage source, so App skips Welcome. */
async function withSource() {
  await idbAdapter('s_test0001').save(serializeCollection(emptyCollection()), null)
  await saveSource({ id: 's_test0001', name: 'This browser', kind: 'idb' })
  await setActive('s_test0001')
}

test('no active source → Welcome, with the sample labeled behind it', async () => {
  render(<App />)
  const dlg = await welcome()
  expect(within(dlg).getByRole('button', { name: /Start fresh/ })).toBeInTheDocument()
  expect(within(dlg).getByRole('button', { name: /Import browser bookmarks/ })).toBeDisabled()
  expect(dlg).toHaveTextContent('Coming in the next update')
  expect(screen.getByText(/Sample library/)).toBeInTheDocument()
})

test('Start fresh → empty library; edits save after 2 s', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(within(await welcome()).getByRole('button', { name: /Start fresh/ }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Welcome to Linkr' })).toBeNull())
  expect(await screen.findByText('Empty library')).toBeInTheDocument()
  expect(await screen.findByText('Saved · This browser')).toBeInTheDocument()
  const id = await getActive()

  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  act(() =>
    useLibrary.getState().edit((d) => {
      d.groups.push({ id: 'g_aaaaaaaa', name: 'Fresh', added: 'x', updated: 'x', links: [], groups: [] })
    }),
  )
  await vi.advanceTimersByTimeAsync(1900)
  expect((await get<{ text: string }>(`doc:${id}`))?.text).not.toContain('Fresh')
  await vi.advanceTimersByTimeAsync(200)
  vi.useRealTimers()
  await waitFor(async () => expect((await get<{ text: string }>(`doc:${id}`))?.text).toContain('Fresh'))
  expect(await screen.findByText('Saved · This browser')).toBeInTheDocument()
})

test('conflict status opens ConflictDialog; Keep all mine resolves every conflict as mine', async () => {
  vi.mocked(getPendingConflicts).mockReturnValue([
    { key: 'l_a:title', id: 'l_a', kind: 'field', field: 'title', mine: 'Mine A', theirs: 'Theirs A' },
    { key: 'l_b:url', id: 'l_b', kind: 'field', field: 'url', mine: 'https://m.test', theirs: 'https://t.test' },
  ])
  await withSource()
  const user = userEvent.setup()
  render(<App />)
  await screen.findByText('Saved · This browser')
  act(() => useLibrary.getState().setStatus('conflict', '2 conflicts to resolve'))
  const dlg = await screen.findByRole('dialog', { name: /conflict/i })
  expect(dlg).toHaveTextContent('Mine A')
  expect(dlg).toHaveTextContent('Theirs A')
  await user.click(within(dlg).getByRole('button', { name: 'Keep all mine' }))
  expect(resolveConflicts).toHaveBeenCalledWith({ 'l_a:title': 'mine', 'l_b:url': 'mine' })
})

test('locked status asks for the passphrase', async () => {
  await withSource()
  render(<App />)
  await screen.findByText('Saved · This browser')
  act(() => useLibrary.getState().setStatus('locked', 'Passphrase needed'))
  const dlg = await screen.findByRole('dialog', { name: /Unlock/ })
  expect(within(dlg).getByLabelText('Passphrase')).toHaveAttribute('type', 'password')
  expect(dlg).toHaveTextContent('If you lose this passphrase, your bookmarks cannot be recovered.')
})

test('a newer file opens read-only with a banner', async () => {
  await withSource()
  render(<App />)
  await screen.findByText('Saved · This browser')
  act(() => useLibrary.getState().load({ ...emptyCollection(), version: 2 }, true))
  expect(await screen.findByText('This file was made by a newer Linkr. Read-only.')).toBeInTheDocument()
})

test('Connect GitHub Gist creates a secret Gist and never shows the token', async () => {
  const f = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') return json({ id: 'gist123' })
    return json({ files: { 'linkr.yaml': { content: 'version: 1\ngroups: []\n' } }, history: [{ version: 'v1' }] })
  })
  vi.stubGlobal('fetch', f)
  const user = userEvent.setup()
  render(<App />)
  const dlg = await welcome()
  await user.click(within(dlg).getByRole('button', { name: /Connect GitHub Gist/ }))
  expect(dlg).toHaveTextContent(
    'Secret Gists are unlisted, not private: anyone with the link can read them. Turn on encryption to keep links private.',
  )
  await user.type(within(dlg).getByLabelText('GitHub token'), TOKEN)
  await user.click(within(dlg).getByRole('button', { name: 'Connect Gist' }))
  expect(await screen.findByText('Saved · GitHub Gist')).toBeInTheDocument()
  const [url, init] = f.mock.calls[0]
  expect(url).toBe('https://api.github.com/gists')
  expect(JSON.parse(String(init?.body))).toMatchObject({ public: false })
  expect(await listSources()).toEqual([expect.objectContaining({ kind: 'gist', gistId: 'gist123' })])
  expect(document.body.innerHTML).not.toContain(TOKEN)
})

test('a rejected Gist token shows what to do, without the token', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ message: 'Bad credentials' }, 401)))
  const user = userEvent.setup()
  render(<App />)
  const dlg = await welcome()
  await user.click(within(dlg).getByRole('button', { name: /Connect GitHub Gist/ }))
  await user.type(within(dlg).getByLabelText('GitHub token'), TOKEN)
  await user.click(within(dlg).getByRole('button', { name: 'Connect Gist' }))
  expect(await within(dlg).findByRole('alert')).toHaveTextContent(/GitHub rejected this token/)
  expect(document.body.innerHTML).not.toContain(TOKEN)
  expect(await listSources()).toEqual([])
})

test('adding an unencrypted repo file in a public repo warns first', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ private: false })))
  await withSource()
  const user = userEvent.setup()
  render(<App />)
  await screen.findByText('Saved · This browser')
  await user.click(screen.getByRole('button', { name: 'Sources' }))
  const dlg = await screen.findByRole('dialog', { name: 'Sources' })
  await user.selectOptions(within(dlg).getByLabelText('Kind'), 'github-file')
  await user.type(within(dlg).getByLabelText('GitHub token'), TOKEN)
  await user.type(within(dlg).getByLabelText('Owner'), 'me')
  await user.type(within(dlg).getByLabelText('Repository'), 'pub')
  await user.click(within(dlg).getByRole('button', { name: 'Save library here' }))
  expect(await within(dlg).findByText('This repo is public. Anyone can read your bookmarks. Encrypt first?')).toBeInTheDocument()
})

/** Sources dialog with a github-file form filled in for me/<repo>. */
async function repoForm(repo: string) {
  await withSource()
  const user = userEvent.setup()
  render(<App />)
  await screen.findByText('Saved · This browser')
  await user.click(screen.getByRole('button', { name: 'Sources' }))
  const dlg = await screen.findByRole('dialog', { name: 'Sources' })
  await user.selectOptions(within(dlg).getByLabelText('Kind'), 'github-file')
  await user.type(within(dlg).getByLabelText('GitHub token'), TOKEN)
  await user.type(within(dlg).getByLabelText('Owner'), 'me')
  await user.type(within(dlg).getByLabelText('Repository'), repo)
  return { user, dlg }
}
const UNKNOWN = 'Couldn’t check whether this repo is public. Encrypt first to be safe?'

test('the public-repo check fails closed', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))))
  const { user, dlg } = await repoForm('maybe')
  await user.click(within(dlg).getByRole('button', { name: 'Save library here' }))
  expect(await within(dlg).findByText(UNKNOWN)).toBeInTheDocument()
})

test('a warning is per repo: another repo is checked again', async () => {
  const f = vi.fn(async (url: string) => (url.includes('/repos/') && !url.includes('/contents/') ? json({ private: false }) : json({}, 404)))
  vi.stubGlobal('fetch', f)
  const { user, dlg } = await repoForm('pub')
  await user.click(within(dlg).getByRole('button', { name: 'Save library here' }))
  await within(dlg).findByRole('button', { name: 'Save unencrypted' })
  await user.type(within(dlg).getByLabelText('Repository'), '2')
  await user.click(within(dlg).getByRole('button', { name: 'Save library here' }))
  await within(dlg).findByRole('button', { name: 'Save unencrypted' })
  expect(f.mock.calls.filter(([u]) => String(u).endsWith('/repos/me/pub2'))).toHaveLength(1)
})

test('Save here to a saved public repo file warns first', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ private: false })))
  await saveSource({ id: 's_repo0001', name: 'me/pub', kind: 'github-file', owner: 'me', repo: 'pub', path: 'linkr.yaml', branch: 'main' })
  await withSource()
  const user = userEvent.setup()
  render(<App />)
  await screen.findByText('Saved · This browser')
  await user.click(screen.getByRole('button', { name: 'Sources' }))
  const dlg = await screen.findByRole('dialog', { name: 'Sources' })
  await user.click(within(dlg).getByRole('button', { name: 'Save here' }))
  expect(await within(dlg).findByText('This repo is public. Anyone can read your bookmarks. Encrypt first?')).toBeInTheDocument()
})

test('Apply sends each pick, mixed', async () => {
  vi.mocked(getPendingConflicts).mockReturnValue([
    { key: 'l_a:title', id: 'l_a', kind: 'field', field: 'title', mine: 'Mine A', theirs: 'Theirs A' },
    { key: 'l_b:url', id: 'l_b', kind: 'field', field: 'url', mine: 'https://m.test', theirs: 'https://t.test' },
  ])
  vi.mocked(resolveConflicts).mockClear()
  await withSource()
  const user = userEvent.setup()
  render(<App />)
  await screen.findByText('Saved · This browser')
  act(() => useLibrary.getState().setStatus('conflict', '2 conflicts to resolve'))
  const dlg = await screen.findByRole('dialog', { name: /conflict/i })
  await user.click(within(dlg).getAllByRole('radio', { name: /Theirs/ })[1])
  await user.click(within(dlg).getByRole('button', { name: 'Apply' }))
  expect(resolveConflicts).toHaveBeenCalledWith({ 'l_a:title': 'mine', 'l_b:url': 'theirs' })
})
