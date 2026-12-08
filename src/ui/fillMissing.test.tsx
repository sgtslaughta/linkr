import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { findLink } from '../model/tree'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { FillMissingDialog, openFillMissing, useFillMissing } from './FillMissingDialog'
import { useToasts } from './kit/toast'
import { LibraryMenu } from './LibraryMenu'
import { tipText } from './tooltip/testkit'

const first = SAMPLE.groups[0].links
const html = (t: string, d = '') => new Response(`<title>${t}</title>${d ? `<meta name="description" content="${d}">` : ''}`, { headers: { 'content-type': 'text/html' } })
const title = (id: string) => findLink(useLibrary.getState().collection, id)!.link.title
const go = () => userEvent.click(screen.getByRole('button', { name: /^Look up \d+ link/ }))
const desc = (id: string) => findLink(useLibrary.getState().collection, id)!.link.desc

beforeEach(() => {
  vi.unstubAllGlobals()
  useToasts.setState({ items: [] })
  useFillMissing.setState({ open: false, ids: undefined })
  const c = structuredClone(SAMPLE)
  c.groups[0].links[0].title = ''
  c.groups[0].links[0].desc = undefined
  c.groups[0].links[1].title = c.groups[0].links[1].url
  c.groups[0].links[1].desc = undefined
  c.groups[0].links[0].url = 'https://one.corp/a'
  c.groups[0].links[1].url = 'https://two.corp/b'
  c.groups[0].links[1].title = 'https://two.corp/b'
  act(() => useLibrary.getState().load(c))
})

test('selected links lacking data: progress, preview, untick, apply in one undo step', async () => {
  vi.stubGlobal('fetch', async (u: string) => html(`Page ${u}`, 'Desc'))
  const ids = [first[0].id, first[1].id]
  render(<FillMissingDialog />)
  act(() => openFillMissing(ids))
  await go()
  const list = await screen.findByRole('list', { name: 'Proposed changes' })
  const boxes = screen.getAllByRole('checkbox')
  await userEvent.click(boxes[1]) // second link stays as it was
  const before = useLibrary.getState().collection
  await userEvent.click(screen.getByRole('button', { name: /^Apply/ }))
  expect(title(first[0].id)).toMatch(/^Page /)
  expect(desc(first[0].id)).toBe('Desc')
  expect(title(first[1].id)).toBe('https://two.corp/b')
  expect(useToasts.getState().items.at(-1)?.message).toMatch(/^Filled \d+ link/)
  act(() => useToasts.getState().items.at(-1)!.action!.run())
  expect(useLibrary.getState().collection).toEqual(before)
  expect(list).toBeTruthy()
})

test('only the URL fallback: empty title gets it, a title equal to the URL does not', async () => {
  render(<FillMissingDialog />)
  act(() => openFillMissing([first[0].id, first[1].id]))
  await go()
  await screen.findByRole('list', { name: 'Proposed changes' })
  expect(screen.getAllByRole('checkbox')).toHaveLength(1)
  await userEvent.click(screen.getByRole('button', { name: /^Apply/ }))
  expect(title(first[0].id)).not.toBe('')
  expect(title(first[1].id)).toBe('https://two.corp/b')
})

test('cancel stops the lookup and keeps the partial result', async () => {
  vi.stubGlobal('fetch', (_u: string, o: RequestInit) => new Promise((_, rej) => o.signal!.addEventListener('abort', () => rej(new Error('x')))))
  render(<FillMissingDialog />)
  act(() => openFillMissing([first[0].id]))
  await go()
  await userEvent.click(await screen.findByRole('button', { name: 'Cancel lookup' }))
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^Cancelled after 0 of 1/))
})

test('the library menu item opens it over the whole library; disabled and explained when read-only', async () => {
  render(
    <>
      <LibraryMenu onImport={() => {}} onExport={() => {}} onDuplicates={() => {}} onTrash={() => {}} />
      <FillMissingDialog />
    </>,
  )
  await userEvent.click(screen.getByRole('button', { name: /Library/ }))
  await userEvent.click(screen.getByRole('menuitem', { name: /Fill in missing/ }))
  expect(await screen.findByRole('dialog', { name: /Fill in missing/ })).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  act(() => useLibrary.setState({ readOnly: true }))
  await userEvent.click(screen.getByRole('button', { name: /Library/ }))
  expect(screen.getByRole('menuitem', { name: /Fill in missing/ })).toHaveAttribute('aria-disabled', 'true')
  act(() => useLibrary.setState({ readOnly: false }))
})

test('read-only: Look up is off and says the canonical read-only reason', async () => {
  render(<FillMissingDialog />)
  act(() => (useLibrary.setState({ readOnly: true }), openFillMissing()))
  const look = await screen.findByRole('button', { name: /^Look up/ })
  expect(tipText(look)).toBe('Read-only library: Save a copy… to edit')
  act(() => useLibrary.setState({ readOnly: false }))
})

test('P2-076: Cancel in the footer closes without a lookup', async () => {
  const fetchSpy = vi.fn()
  vi.stubGlobal('fetch', fetchSpy)
  render(<FillMissingDialog />)
  act(() => openFillMissing())
  await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
  expect(useFillMissing.getState().open).toBe(false)
  expect(fetchSpy).not.toHaveBeenCalled()
  vi.unstubAllGlobals()
})

test('opening makes no request; only ticked hosts are fetched; query-string links start unticked', async () => {
  const c = structuredClone(SAMPLE)
  const [a, b] = c.groups[0].links
  const q = c.groups[1].links[0]
  a.title = ''
  a.url = 'https://one.corp/a'
  b.title = ''
  b.url = 'https://two.corp/b'
  q.title = ''
  q.url = 'https://one.corp/run?job=1'
  act(() => useLibrary.getState().load(c))
  const f = vi.fn(async () => html('T'))
  vi.stubGlobal('fetch', f)
  render(<FillMissingDialog />)
  act(() => openFillMissing([a.id, b.id, q.id]))
  const sites = await screen.findByRole('list', { name: 'Sites to visit' })
  await new Promise((r) => setTimeout(r, 50))
  expect(f).not.toHaveBeenCalled()
  const boxes = within(sites).getAllByRole('checkbox')
  expect(boxes.map((x) => (x as HTMLInputElement).checked)).toEqual([true, false, true]) // one.corp, one.corp?, two.corp
  expect(sites).toHaveTextContent('may trigger an action')
  expect(sites).toHaveTextContent('one.corp · 1 link')
  await userEvent.click(boxes[2]) // untick two.corp
  await userEvent.click(screen.getByRole('button', { name: 'Look up 1 link' }))
  await screen.findByRole('list', { name: 'Proposed changes' })
  expect(f.mock.calls.map((x) => (x as unknown as string[])[0])).toEqual(['https://one.corp/a'])
})

test('one Show addresses toggle for every site (one tab stop per row), and Select all', async () => {
  const c = structuredClone(SAMPLE)
  const [a, b] = c.groups[0].links
  a.title = ''
  a.url = 'https://one.corp/a'
  b.title = ''
  b.url = 'https://two.corp/z'
  act(() => useLibrary.getState().load(c))
  render(<FillMissingDialog />)
  act(() => openFillMissing([a.id, b.id]))
  const list = await screen.findByRole('list', { name: 'Sites to visit' })
  expect(within(list).queryAllByRole('button')).toHaveLength(0)
  const all = screen.getByRole('checkbox', { name: /Select all/ })
  expect(all).toBeChecked()
  await userEvent.click(all)
  expect(within(list).getAllByRole('checkbox').every((x) => !(x as HTMLInputElement).checked)).toBe(true)
  await userEvent.click(all)
  expect(within(list).getAllByRole('checkbox').every((x) => (x as HTMLInputElement).checked)).toBe(true)
})

test('a host row expands to the exact URLs; reopening for other links recomputes', async () => {
  const c = structuredClone(SAMPLE)
  const [a, b] = c.groups[0].links
  a.title = ''
  a.url = 'https://one.corp/a/b?x=1'
  b.title = ''
  b.url = 'https://two.corp/z'
  act(() => useLibrary.getState().load(c))
  render(<FillMissingDialog />)
  act(() => openFillMissing([a.id]))
  const more = await screen.findByRole('button', { name: 'Show addresses' })
  expect(more).toHaveAttribute('aria-expanded', 'false')
  await userEvent.click(more)
  expect(more).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByText('/a/b?x=1')).toBeInTheDocument()
  act(() => openFillMissing([b.id]))
  expect(await screen.findByText(/two\.corp · 1 link/)).toBeInTheDocument()
  expect(screen.queryByText(/one\.corp/)).toBeNull()
})
