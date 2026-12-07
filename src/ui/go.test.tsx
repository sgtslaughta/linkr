import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear } from 'idb-keyval'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import { nav } from '../app/goBoot'
import { encrypt } from '../crypto/crypto'
import { emptyCollection, type Collection } from '../model/types'
import { serializeCollection } from '../model/yaml'
import { useSources } from '../storage/connect'
import { idbAdapter } from '../storage/local'
import { saveSource, setActive } from '../storage/sources'
import { useLibrary } from '../store/library'
import { runWizard, startAt } from './sources/wizardTestkit'
import { AddFromPage } from './AddFromPage'
import { SetupPage } from './SetupPage'
import { tipText } from './tooltip/testkit'

const PALETTE = 'Search links, groups and commands'

const T = '2026-01-01T00:00:00.000Z'
const lib = (): Collection => ({
  ...emptyCollection(),
  groups: [
    {
      id: 'g_aaaaaaaa',
      name: 'Dev',
      added: T,
      updated: T,
      groups: [],
      links: [
        { id: 'l_aaaaaaa1', url: 'https://github.com/', title: 'GitHub', short: 'gh', added: T, updated: T },
        { id: 'l_aaaaaaa2', url: 'https://docs.example/', title: 'Docs', short: 'docs', added: T, updated: T },
      ],
    },
  ],
})

async function withSource(text = serializeCollection(lib()), encrypted?: true, id = 's_test0001') {
  await idbAdapter(id).save(text, null)
  await saveSource({ id, name: 'This browser', kind: 'idb', encrypted })
  await setActive(id)
}
const visit = (url: string) => history.replaceState(null, '', url)

beforeEach(async () => {
  await clear()
  act(() => {
    useLibrary.getState().load(emptyCollection())
    useLibrary.getState().setStatus('idle')
  })
  useSources.setState({ ready: false, sources: [], activeId: null, sample: false })
})
afterEach(() => {
  vi.restoreAllMocks()
  visit('/')
})

test('?go= with no match opens the palette with the query and drops ?go=', async () => {
  await withSource()
  const go = vi.spyOn(nav, 'replace').mockImplementation(() => {})
  visit('/?go=zz')
  render(<App />)
  const box = await screen.findByRole('combobox', { name: PALETTE })
  expect(box).toHaveValue('zz')
  expect(location.search).not.toContain('go=')
  expect(go).not.toHaveBeenCalled()
}, 15000)

test('?go= with a match redirects with location.replace', async () => {
  await withSource()
  const go = vi.spyOn(nav, 'replace').mockImplementation(() => {})
  visit('/?go=GH')
  render(<App />)
  await waitFor(() => expect(go).toHaveBeenCalledWith('https://github.com/'))
  expect(go).toHaveBeenCalledTimes(1)
}, 15000)

test('no source: Welcome first, then Start fresh opens the palette with the query', async () => {
  const user = userEvent.setup()
  visit('/?go=gh')
  render(<App />)
  const dlg = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  await startAt(user, dlg, 'Local', 'Browser storage')
  await runWizard(user, dlg)
  expect(await screen.findByRole('combobox', { name: PALETTE })).toHaveValue('gh')
  expect(location.search).not.toContain('go=')
})

test('locked: the passphrase dialog explains, then a correct passphrase continues to the link', async () => {
  await withSource(await encrypt(serializeCollection(lib()), 'secret pass'), true)
  const go = vi.spyOn(nav, 'replace').mockImplementation(() => {})
  const user = userEvent.setup()
  visit('/?go=gh')
  render(<App />)
  const dlg = await screen.findByRole('dialog', { name: /Unlock/ })
  expect(dlg).toHaveTextContent('go-link “gh”')
  expect(go).not.toHaveBeenCalled()
  await user.type(within(dlg).getByLabelText('Passphrase'), 'secret pass')
  await user.click(within(dlg).getByRole('button', { name: 'Unlock' }))
  await waitFor(() => expect(go).toHaveBeenCalledWith('https://github.com/'))
})

test('locked, then Not now: the palette opens with the query', async () => {
  await withSource(await encrypt(serializeCollection(lib()), 'secret pass'), true, 's_test0002')
  const user = userEvent.setup()
  visit('/?go=gh')
  render(<App />)
  const dlg = await screen.findByRole('dialog', { name: /Unlock/ })
  await user.click(within(dlg).getByRole('button', { name: 'Not now' }))
  expect(await screen.findByRole('combobox', { name: PALETTE })).toHaveValue('gh')
  expect(location.search).not.toContain('go=')
})

test('Setup shows the search URL, and an empty state with no shortnames', async () => {
  act(() => useLibrary.getState().load(emptyCollection()))
  render(<SetupPage />)
  const field = screen.getByRole('textbox', { name: 'Search URL' })
  expect(field).toHaveAttribute('readonly')
  expect((field as HTMLInputElement).value).toMatch(/\?go=%s$/)
  expect(screen.getByText('No shortnames yet')).toBeInTheDocument()
  expect(tipText(screen.getByRole('button', { name: /Copy URL/ }))).toBeTruthy()
})

test('Setup lists shortnames sorted, archived left out', async () => {
  const c = lib()
  c.groups[0].links.push({ id: 'l_aaaaaaa3', url: 'https://old.example/', title: 'Old', short: 'aa', archived: true, added: T, updated: T })
  act(() => useLibrary.getState().load(c))
  render(<SetupPage />)
  const rows = within(screen.getByRole('table', { name: 'Your shortnames' })).getAllByRole('row').slice(1)
  expect(rows.map((r) => r.textContent)).toEqual(['docsDocs', 'ghGitHub'])
})

test('#/add: a source that fails to open shows the error with Sources and Back', async () => {
  const onSources = vi.fn()
  act(() => {
    useLibrary.getState().load(emptyCollection(), true)
    useLibrary.getState().setStatus('error', 'Token rejected — check it in Sources')
  })
  useSources.setState({ ready: true, activeId: 's_x', sample: true })
  render(<AddFromPage draft={{ url: 'https://n.example', title: '', desc: '', preview: '', icon: '', rejected: false }} onSources={onSources} />)
  expect(screen.getByRole('alert')).toHaveTextContent('Token rejected')
  expect(screen.queryByText('Loading your library…')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /Sources/ }))
  expect(onSources).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Back to library' })).toBeInTheDocument()
})
