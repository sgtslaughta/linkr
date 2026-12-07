import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear, get } from 'idb-keyval'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { emptyCollection, FORMAT_VERSION } from '../model/types'
import { serializeCollection } from '../model/yaml'
import { idbAdapter } from '../storage/local'
import { useLibrary } from '../store/library'
import { getActive, listSources, saveSource, setActive } from '../storage/sources'
import { resolveConflicts, getPendingConflicts } from '../storage/sync'
import { runWizard, startAt, toFinish } from './sources/wizardTestkit'
import { KIND_LABEL } from '../storage/connect'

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

test('no active source → Welcome: local, remote or the demo, with the demo labeled behind it', async () => {
  render(<App />)
  const dlg = await welcome()
  expect(within(dlg).getByRole('heading', { name: 'Where should your library live?' })).toBeInTheDocument()
  expect(within(dlg).getByRole('button', { name: /^Local/ })).toBeInTheDocument()
  expect(within(dlg).getByRole('button', { name: /^Remote/ })).toBeInTheDocument()
  expect(within(dlg).getByRole('button', { name: 'Import browser bookmarks' })).not.toBeOff()
  expect(within(dlg).getByRole('button', { name: 'Explore the demo' })).toBeInTheDocument()
  expect(within(dlg).queryByText(/Choose where your YAML file lives/)).toBeNull()
  expect(screen.getByText(/Demo library/)).toBeInTheDocument()
})

test('Welcome dialog carries the welcome-modal class (blurs the app behind it)', async () => {
  render(<App />)
  const dlg = await welcome()
  expect(dlg).toHaveClass('welcome-modal')
})

test('Welcome shows the logo mark beside its heading; the heading name stays exact', async () => {
  const user = userEvent.setup()
  render(<App />)
  const dlg = await welcome()
  expect(dlg.querySelector('.modal-h .modal-icon svg')).toBeInTheDocument()
  expect(within(dlg).getByRole('heading', { name: 'Welcome to Linkr' })).toBeInTheDocument()
  await user.click(within(dlg).getByRole('button', { name: /^Local/ }))
  const step = screen.getByRole('dialog', { name: 'Add a source' })
  expect(step.querySelector('.modal-icon')).toBeNull()
})

const kindsShown = (dlg: HTMLElement) => within(dlg).getAllByRole('radio').map((r) => r.querySelector('.ch-t')?.textContent)

test('Local shows only local kinds; Remote only remote ones; all kinds stay one click away', async () => {
  const user = userEvent.setup()
  render(<App />)
  let dlg = await welcome()
  await user.click(within(dlg).getByRole('button', { name: /^Local/ }))
  expect(kindsShown(dlg)).toEqual(['Browser storage', KIND_LABEL.file])
  await user.click(within(dlg).getByRole('button', { name: 'Show all storage types' }))
  expect(kindsShown(dlg)).toHaveLength(8)
  await user.click(within(dlg).getByRole('button', { name: 'Back' }))
  dlg = await welcome()
  await user.click(within(dlg).getByRole('button', { name: /^Remote/ }))
  expect(kindsShown(dlg)).toEqual(['GitHub Gist', 'GitHub repo file', 'GitLab snippet', 'GitLab repo file', 'S3 / S3-compatible', 'URL, read-only'])
})

test('Explore the demo closes Welcome and leaves the demo open', async () => {
  const user = userEvent.setup()
  render(<App />)
  const dlg = await welcome()
  await user.click(within(dlg).getByRole('button', { name: 'Explore the demo' }))
  expect(screen.queryByRole('dialog', { name: 'Welcome to Linkr' })).toBeNull()
  expect(screen.getByText(/Demo library/)).toBeInTheDocument()
})

test('right after setup the empty library offers Import bookmarks', async () => {
  const user = userEvent.setup()
  render(<App />)
  await startAt(user, await welcome(), 'Local', 'Browser storage')
  await runWizard(user, screen.getByRole('dialog', { name: 'Add a source' }))
  await user.click(await screen.findByRole('button', { name: 'Import bookmarks' }))
  expect(await screen.findByRole('dialog', { name: 'Import bookmarks' })).toBeInTheDocument()
})

test('Start fresh → empty library; edits save after 2 s', async () => {
  const user = userEvent.setup()
  render(<App />)
  const dlg = await welcome()
  await startAt(user, dlg, 'Local', 'Browser storage')
  await runWizard(user, dlg)
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add a source' })).toBeNull())
  expect(await screen.findByText('No links yet')).toBeInTheDocument()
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

test('conflict status opens ConflictDialog; Keep all from this device resolves every conflict as mine', async () => {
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
  // 105: the sides are named, the device and the source
  expect(within(dlg).getAllByText('This device')).toHaveLength(2)
  expect(within(dlg).getAllByText('This browser')).toHaveLength(2)
  expect(within(dlg).getByRole('button', { name: 'Take all from This browser' })).toBeInTheDocument()
  await user.click(within(dlg).getByRole('button', { name: 'Keep all from this device' }))
  expect(resolveConflicts).toHaveBeenCalledWith({ 'l_a:title': 'mine', 'l_b:url': 'mine' })
})

test('locked status asks for the passphrase', async () => {
  await withSource()
  render(<App />)
  await screen.findByText('Saved · This browser')
  act(() => useLibrary.getState().setStatus('locked', 'Passphrase needed'))
  const dlg = await screen.findByRole('dialog', { name: /Unlock/ })
  expect(within(dlg).getByLabelText('Passphrase')).toHaveAttribute('type', 'password')
  expect(dlg).toHaveTextContent('If you lose this passphrase, your links can’t be recovered.')
  // 103: the storage warning only once Remember is ticked
  expect(dlg).not.toHaveTextContent(/stored unencrypted/i)
  await userEvent.setup().click(within(dlg).getByRole('checkbox', { name: /Remember on this device/ }))
  expect(dlg).toHaveTextContent(/stored unencrypted in this browser/i)
})

test('a newer file opens read-only with a banner', async () => {
  await withSource()
  render(<App />)
  await screen.findByText('Saved · This browser')
  act(() => useLibrary.getState().load({ ...emptyCollection(), version: FORMAT_VERSION + 1 }, true))
  expect(await screen.findByText('This file was made by a newer Linkr. Read-only.')).toBeInTheDocument()
})

test('Connect GitHub Gist creates a secret Gist and never shows the token', async () => {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') return json({ id: 'gist123' })
    if (url.endsWith('/user')) return json({ login: 'me' })
    return json({ files: { 'linkr.yaml': { content: 'version: 1\ngroups: []\n' } }, history: [{ version: 'v1' }] })
  })
  vi.stubGlobal('fetch', f)
  const user = userEvent.setup()
  render(<App />)
  const dlg = await welcome()
  await startAt(user, dlg, 'Remote', 'GitHub Gist')
  expect(dlg).toHaveTextContent(
    'Secret Gists are unlisted, not private: anyone with the link can read them. Turn on encryption to keep links private.',
  )
  await user.type(within(dlg).getByLabelText('GitHub token'), TOKEN)
  await runWizard(user, dlg)
  expect(await screen.findByText('Saved · GitHub Gist')).toBeInTheDocument()
  const [url, init] = f.mock.calls.find(([, i]) => i?.method === 'POST')!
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
  await startAt(user, dlg, 'Remote', 'GitHub Gist')
  await user.type(within(dlg).getByLabelText('GitHub token'), TOKEN)
  await user.click(within(dlg).getByRole('button', { name: 'Continue' }))
  expect(await within(dlg).findByText(/GitHub rejected this token/)).toBeInTheDocument()
  expect(within(dlg).getByRole('button', { name: 'Continue' })).toBeOff()
  expect(document.body.innerHTML).not.toContain(TOKEN)
  expect(await listSources()).toEqual([])
})

/** GitHub: no linkr.yaml yet; the repo is public (or `repo` answers as given) and the token can push. */
const github = (repo: () => Response | Promise<Response> = () => json({ private: false, permissions: { push: true } })) =>
  vi.fn(async (url: string) => (url.includes('/contents/') ? json({}, 404) : repo()))

test('adding an unencrypted repo file in a public repo warns first', async () => {
  vi.stubGlobal('fetch', github())
  const { user, dlg } = await repoForm('pub')
  await runWizard(user, dlg)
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
  await user.click(within(dlg).getByRole('button', { name: 'Add a source' }))
  await user.click(within(dlg).getByRole('radio', { name: /GitHub repo file/ }))
  await user.click(within(dlg).getByRole('button', { name: 'Continue' }))
  await user.type(within(dlg).getByLabelText('GitHub token'), TOKEN)
  await user.type(within(dlg).getByLabelText('Owner'), 'me')
  await user.type(within(dlg).getByLabelText('Repository'), repo)
  return { user, dlg }
}
const UNKNOWN = 'Couldn’t check whether this repo is public. Encrypt first to be safe?'

test('the public-repo check fails closed', async () => {
  // the file is missing (so Linkr would create it), but the repo itself can't be looked up
  vi.stubGlobal('fetch', github(() => Promise.reject(new TypeError('offline'))))
  const { user, dlg } = await repoForm('maybe')
  await runWizard(user, dlg)
  expect(await within(dlg).findByText(UNKNOWN)).toBeInTheDocument()
})

test('a warning is per repo: another repo is checked again', async () => {
  const f = github()
  vi.stubGlobal('fetch', f)
  const { user, dlg } = await repoForm('pub')
  await runWizard(user, dlg)
  await within(dlg).findByRole('button', { name: 'Save unencrypted' })
  await user.click(within(dlg).getByRole('button', { name: /Connect/ })) // the stepper: back to a completed step
  await user.type(within(dlg).getByLabelText('Repository'), '2')
  const repoCalls = () => f.mock.calls.filter(([u]) => String(u).endsWith('/repos/me/pub2')).length
  // Check looks the repo up too: count only what Finish adds, i.e. the public-repo check itself
  const finish = await toFinish(user, dlg)
  const before = repoCalls()
  await user.click(finish)
  await within(dlg).findByRole('button', { name: 'Save unencrypted' })
  expect(repoCalls() - before).toBe(1)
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
  await user.click(within(dlg).getByRole('button', { name: 'Options for me/pub' }))
  await user.click(screen.getByRole('menuitem', { name: 'Save library here' }))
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
  await user.click(within(dlg).getAllByRole('radio', { name: /^This browser/ })[1])
  await user.click(within(dlg).getByRole('button', { name: 'Apply' }))
  expect(resolveConflicts).toHaveBeenCalledWith({ 'l_a:title': 'mine', 'l_b:url': 'theirs' })
})
