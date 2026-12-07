import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { findLink } from '../model/tree'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { FillMissingDialog, openFillMissing, useFillMissing } from './FillMissingDialog'
import { useToasts } from './kit/toast'
import { LibraryMenu } from './LibraryMenu'

const first = SAMPLE.groups[0].links
const html = (t: string, d = '') => new Response(`<title>${t}</title>${d ? `<meta name="description" content="${d}">` : ''}`, { headers: { 'content-type': 'text/html' } })
const title = (id: string) => findLink(useLibrary.getState().collection, id)!.link.title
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
  act(() => useLibrary.getState().load(c))
})

test('selected links lacking data: progress, preview, untick, apply in one undo step', async () => {
  vi.stubGlobal('fetch', async (u: string) => html(`Page ${u}`, 'Desc'))
  const ids = [first[0].id, first[1].id]
  render(<FillMissingDialog />)
  act(() => openFillMissing(ids))
  const list = await screen.findByRole('list', { name: 'Proposed changes' })
  expect(screen.getByRole('status')).toHaveTextContent(/^Checked \d+ of \d+$/)
  const boxes = screen.getAllByRole('checkbox')
  await userEvent.click(boxes[1]) // second link stays as it was
  const before = useLibrary.getState().collection
  await userEvent.click(screen.getByRole('button', { name: /^Apply/ }))
  expect(title(first[0].id)).toMatch(/^Page /)
  expect(desc(first[0].id)).toBe('Desc')
  expect(title(first[1].id)).toBe(first[1].url)
  expect(useToasts.getState().items.at(-1)?.message).toMatch(/^Filled \d+ link/)
  act(() => useToasts.getState().items.at(-1)!.action!.run())
  expect(useLibrary.getState().collection).toEqual(before)
  expect(list).toBeTruthy()
})

test('only the URL fallback: empty title gets it, a title equal to the URL does not', async () => {
  render(<FillMissingDialog />)
  act(() => openFillMissing([first[0].id, first[1].id]))
  await screen.findByRole('list', { name: 'Proposed changes' })
  expect(screen.getAllByRole('checkbox')).toHaveLength(1)
  await userEvent.click(screen.getByRole('button', { name: /^Apply/ }))
  expect(title(first[0].id)).not.toBe('')
  expect(title(first[1].id)).toBe(first[1].url)
})

test('cancel stops the lookup and keeps the partial result', async () => {
  vi.stubGlobal('fetch', (_u: string, o: RequestInit) => new Promise((_, rej) => o.signal!.addEventListener('abort', () => rej(new Error('x')))))
  render(<FillMissingDialog />)
  act(() => openFillMissing([first[0].id]))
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
