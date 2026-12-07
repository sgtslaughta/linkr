import { appUrl } from '../capture/bookmarklet'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear } from 'idb-keyval'
import { beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import type { AddDraft } from '../app/route'
import { collectLinks, findLink, removeItem } from '../model/tree'
import { useSources } from '../storage/connect'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { AddFromPage } from './AddFromPage'
import { useToasts } from './kit/toast'
import { SetupPage } from './SetupPage'
import { Shell } from './Shell'
import { runWizard, startAt } from './sources/wizardTestkit'
import { tipText } from './tooltip/testkit'

const draft = (d: Partial<AddDraft> = {}): AddDraft => ({ url: 'https://new.example', title: 'New', desc: '', preview: '', icon: '', rejected: false, ...d })
const groups = () => useLibrary.getState().collection.groups
const every = () => groups().flatMap((g) => collectLinks(g, true))

beforeEach(async () => {
  await clear()
  localStorage.clear()
  location.hash = '#/add'
  useToasts.setState({ items: [] })
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
})

test('Save adds the link to the first group, goes home and says where', async () => {
  render(<AddFromPage draft={draft()} />)
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(collectLinks(groups()[0], false).some((l) => l.title === 'New' && l.url === 'https://new.example')).toBe(true)
  expect(location.hash).toBe('#/')
  const t = useToasts.getState().items.at(-1)
  expect(t?.message).toBe(`Saved to ${groups()[0].name}`)
  expect(t?.action?.label).toBe('Undo')
  expect(localStorage.getItem('linkr:capture-group')).toBe(groups()[0].id)
})

test('the group picker starts on the last group used', async () => {
  const g = groups()[2]
  localStorage.setItem('linkr:capture-group', g.id)
  render(<AddFromPage draft={draft()} />)
  expect(screen.getByRole('combobox', { name: 'Group' })).toHaveValue(g.id)
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(groups()[2].links.length).toBe(g.links.length + 1)
})

test('a group removed while the form is open falls back to the first group', async () => {
  const g = groups()[2]
  localStorage.setItem('linkr:capture-group', g.id)
  render(<AddFromPage draft={draft()} />)
  act(() => useLibrary.getState().edit((d) => removeItem(d, g.id)))
  expect(screen.getByRole('combobox', { name: 'Group' })).toHaveValue(groups()[0].id)
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(groups()[0].links.some((l) => l.title === 'New')).toBe(true)
})

test('a chosen source still loading shows Loading, not read-only', () => {
  act(() => useLibrary.getState().load(structuredClone(SAMPLE), true))
  useSources.setState({ activeId: 's_x', sample: true })
  render(<AddFromPage draft={draft()} />)
  expect(screen.getByRole('status')).toHaveTextContent('Loading your library…')
  expect(screen.queryByText(/read-only/)).toBeNull()
  useSources.setState({ activeId: null, sample: false })
})

test('a rejected address shows an alert and no Save', () => {
  render(<AddFromPage draft={draft({ url: '', rejected: true })} />)
  expect(screen.getByRole('alert')).toHaveTextContent("can't be saved")
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
})

test('an address already saved says where, and Show it selects it', async () => {
  render(<AddFromPage draft={draft({ url: 'https://www.github.com/?utm_source=x' })} />)
  expect(screen.getByText(/Already saved in/)).toHaveTextContent('“GitHub”')
  expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  const { link, group } = findLink(useLibrary.getState().collection, every().find((l) => l.url === 'https://github.com/')!.id)!
  await userEvent.click(screen.getByRole('button', { name: 'Show it' }))
  expect(location.hash).toBe('#/')
  expect(useLibrary.getState().selection).toEqual({ groupId: group.id, linkId: link.id })
})

test('rendering the add route writes nothing until Save', async () => {
  const rev = useLibrary.getState().rev
  render(<AddFromPage draft={draft()} />)
  await userEvent.type(screen.getByLabelText('Title'), ' page')
  expect(useLibrary.getState().rev).toBe(rev)
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(useLibrary.getState().rev).toBe(rev)
  expect(location.hash).toBe('#/')
})

test('the sample sandbox never takes a saved page', () => {
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useSources.setState({ sample: true })
  })
  render(<AddFromPage draft={draft()} onStart={() => {}} />)
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Get started' })).toBeInTheDocument()
  useSources.setState({ sample: false })
})

test('the first-run tour does not start over the bookmarklet form', async () => {
  location.hash = '#/add?url=https%3A%2F%2Fa.com&title=&desc=&preview=&icon='
  const user = userEvent.setup()
  render(<App />)
  const w = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  await startAt(user, w, 'Local', 'Browser storage')
  await runWizard(user, w)
  await screen.findByRole('dialog', { name: 'Save this page' })
  await new Promise((r) => setTimeout(r, 600)) // past the tour's 400ms start delay
  expect(screen.queryByText(/quick steps show the essentials/)).toBeNull()
})

test('no source: Welcome first, then the Save link form', async () => {
  location.hash = '#/add?url=https%3A%2F%2Fa.com'
  render(<App />)
  const w = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  expect(screen.queryByRole('dialog', { name: 'Save link' })).toBeNull()
  await startAt(userEvent.setup(), w, 'Local', 'Browser storage')
  await runWizard(userEvent.setup(), w)
  // The library loads just after the source is chosen.
  await screen.findByLabelText('URL')
  expect(within(screen.getByRole('dialog', { name: 'Save link' })).getByLabelText('URL')).toHaveValue('https://a.com')
  expect(useToasts.getState().items.map((t) => t.message)).not.toContain('Your library lives in this browser. Add a group to begin.')
  // An empty library gets an Inbox group, in the same undo step.
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(groups().map((g) => [g.name, g.links.map((l) => l.url)])).toEqual([['Inbox', ['https://a.com']]])
})

test('setup page: draggable bookmarklet, copy code, back to library', async () => {
  location.hash = '#/setup'
  const writeText = vi.fn<(s: string) => Promise<void>>(async () => {})
  render(<SetupPage />)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  expect(screen.getByRole('heading', { name: 'Capture and go-links' })).toBeInTheDocument()
  const link = screen.getByRole('link', { name: 'Save to Linkr' })
  expect(link.getAttribute('href')).toMatch(/^javascript:/)
  expect(tipText(link)).toEqual('Drag to your bookmarks bar')
  await userEvent.click(link)
  expect(useToasts.getState().items.at(-1)?.message).toBe('Drag this to your bookmarks bar, or use Copy code')
  await userEvent.click(screen.getByRole('button', { name: 'Copy code' }))
  expect(writeText).toHaveBeenCalledWith(link.getAttribute('href'))
  expect(useToasts.getState().items.at(-1)?.message).toBe('Copied')
  await userEvent.click(screen.getByRole('button', { name: 'Back to library' }))
  expect(location.hash).toBe('#/')
})

test('setup page: plain Linkr bookmark (own URL, no hash) beside the bookmarklet, with Copy link', async () => {
  location.hash = '#/setup'
  const writeText = vi.fn<(s: string) => Promise<void>>(async () => {})
  render(<SetupPage />)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  const plain = screen.getByRole('link', { name: 'Linkr' })
  expect(plain.getAttribute('href')).toBe(appUrl())
  expect(appUrl()).not.toContain('#')
  expect(screen.getByText(/Drag both to your bookmarks bar\. Linkr opens your library and shows the Linkr icon; Save to Linkr saves the page you’re on\./)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Save to Linkr' }).textContent).toBe('▣ Save to Linkr')
  await userEvent.click(screen.getByRole('button', { name: 'Copy link' }))
  expect(writeText).toHaveBeenCalledWith(appUrl())
  expect(location.hash).toBe('#/setup')
})

test('112: on a phone the setup page leads with Copy code', () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('767px'), addEventListener() {}, removeEventListener() {} }))
  render(<SetupPage />)
  const save = screen.getByRole('region', { name: 'Save pages' })
  expect(save).toHaveTextContent(/^Save pagesCopy the code/)
  const first = within(save).getAllByRole('button')[0]
  expect(first).toHaveAccessibleName('Copy code')
  vi.unstubAllGlobals()
})

test('the palette offers Capture and go-links, which opens the setup page', async () => {
  location.hash = '#/'
  const user = userEvent.setup()
  render(<Shell />)
  await user.keyboard('{Control>}k{/Control}capture')
  await user.click(screen.getByRole('option', { name: /Capture and go-links/ }))
  expect(location.hash).toBe('#/setup')
})
