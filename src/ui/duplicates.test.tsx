import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DuplicatesDialog } from './DuplicatesDialog'
import { Toaster } from './kit/toast'
import { useLibrary } from '../store/library'
import { emptyCollection, type Collection, type Link } from '../model/types'
import { findLink } from '../model/tree'
import { tipText } from './tooltip/testkit'

const link = (id: string, url: string, tags: string[], added: string): Link => ({ id, url, title: `T-${id}`, tags, added, updated: added })
const grp = (id: string, links: Link[]) => ({ id, name: id, added: '', updated: '', links, groups: [] })

function dupes(): Collection {
  const c = emptyCollection()
  c.groups = [
    grp('G1', [link('a', 'https://a.com', ['x'], '2025-01-01T00:00:00Z')]),
    grp('G2', [link('b', 'https://www.a.com/', ['y'], '2025-02-01T00:00:00Z'), link('c', 'https://c.com', [], '2025-02-01T00:00:00Z')]),
  ]
  return c
}

const load = (c: Collection) => act(() => useLibrary.getState().load(c))

test('lists cluster, merges into chosen link, one undo restores', async () => {
  load(dupes())
  const user = userEvent.setup()
  render(
    <>
      <DuplicatesDialog open onClose={() => {}} />
      <Toaster />
    </>,
  )
  const sec = screen.getAllByRole('group')[0]
  expect(within(sec).getAllByRole('radio')).toHaveLength(2)
  expect(within(sec).getAllByRole('radio')[0]).toBeChecked()
  await user.click(within(sec).getAllByRole('radio')[1])
  await user.click(screen.getByRole('button', { name: 'Merge into kept link' }))
  const c = useLibrary.getState().collection
  expect(findLink(c, 'a')).toBeUndefined()
  expect(findLink(c, 'b')?.link.tags).toEqual(['y', 'x'])
  expect(c.trash.map((t) => t.item.id)).toEqual(['a'])
  expect(screen.getAllByText('Merged 1 duplicate').length).toBeGreaterThan(0)
  expect(screen.getByText('No duplicates found')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(useLibrary.getState().collection.trash).toHaveLength(0)
  expect(findLink(useLibrary.getState().collection, 'a')).toBeDefined()
  expect(findLink(useLibrary.getState().collection, 'b')?.link.tags).toEqual(['y'])
})

test('merge all merges every cluster in one undo step', async () => {
  const c = dupes()
  c.groups[1].links.push(link('d', 'https://c.com/?utm_source=z', [], '2025-03-01T00:00:00Z'))
  load(c)
  const user = userEvent.setup()
  render(<DuplicatesDialog open onClose={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Merge all' }))
  expect(useLibrary.getState().collection.trash).toHaveLength(2)
  act(() => useLibrary.getState().undo())
  expect(useLibrary.getState().collection.trash).toHaveLength(0)
})

test('stale Keep choice falls back to a link of the same cluster', async () => {
  load(dupes())
  const user = userEvent.setup()
  render(<DuplicatesDialog open onClose={() => {}} />)
  await user.click(within(screen.getAllByRole('group')[0]).getAllByRole('radio')[1]) // keep b
  const c = dupes()
  c.groups[0].links = [link('p', 'https://a.com', [], ''), link('q', 'https://c.com', [], '')]
  c.groups[1].links = [link('r', 'https://a.com', [], ''), link('b', 'https://c.com', [], '')] // b now sits in the c.com cluster
  load(c)
  await user.click(screen.getAllByRole('button', { name: 'Merge into kept link' })[0])
  const live = useLibrary.getState().collection
  expect(live.trash.map((t) => t.item.id)).toEqual(['r'])
  expect(findLink(live, 'b')).toBeDefined()
})

test('default keep skips archived and tags archived rows; ISO dates', () => {
  const c = dupes()
  c.groups[0].links[0].archived = true
  load(c)
  render(<DuplicatesDialog open onClose={() => {}} />)
  const radios = within(screen.getAllByRole('group')[0]).getAllByRole('radio')
  expect(radios[1]).toBeChecked()
  expect(screen.getByText('Archived')).toBeInTheDocument()
  expect(screen.getByText('2025-01-01')).toBeInTheDocument()
})

test('three-item cluster keeps data, trashed links stay whole, shorts merge', async () => {
  const c = emptyCollection()
  const a = link('a', 'https://a.com', ['x'], '2025-01-01T00:00:00Z')
  const b = { ...link('b', 'https://www.a.com/', ['y'], '2025-02-01T00:00:00Z'), short: 'aa', desc: 'full' }
  const d = link('d', 'https://a.com/?utm_x=1', ['z'], '2025-03-01T00:00:00Z')
  c.groups = [grp('G1', [a, b, d])]
  load(c)
  const user = userEvent.setup()
  render(<DuplicatesDialog open onClose={() => {}} />)
  expect(within(screen.getAllByRole('group')[0]).getAllByRole('radio')).toHaveLength(3)
  await user.click(screen.getByRole('button', { name: 'Merge into kept link' }))
  const live = useLibrary.getState().collection
  const kept = findLink(live, 'a')!.link
  expect(kept.tags).toEqual(['x', 'y', 'z'])
  expect(kept.short).toBe('aa')
  expect(kept.desc).toBe('full')
  expect(live.trash).toHaveLength(2)
  expect(live.trash.find((t) => t.item.id === 'b')?.item).toMatchObject({ url: 'https://www.a.com/', tags: ['y'], short: 'aa' })
})

test('read-only disables merging', () => {
  act(() => useLibrary.getState().load(dupes(), true))
  render(<DuplicatesDialog open onClose={() => {}} />)
  expect(screen.getByRole('button', { name: 'Merge into kept link' })).toBeOff()
  expect(screen.getByRole('button', { name: 'Merge all' })).toBeOff()
  // a plain read-only library says so; "made by a newer Linkr" only for a newer file
  expect(tipText(screen.getByRole('button', { name: 'Merge all' }))).toBe('Read-only library: Save a copy… to edit')
})

test('caps rendered sets at 100 but says so', () => {
  const c = emptyCollection()
  c.groups = [grp('G', Array.from({ length: 240 }, (_, i) => link(`l${i}`, `https://s${i % 120}.com`, [], '')))]
  load(c)
  render(<DuplicatesDialog open onClose={() => {}} />)
  expect(screen.getAllByRole('button', { name: 'Merge into kept link' })).toHaveLength(100)
  expect(screen.getByRole('status')).toHaveTextContent('120 sets of duplicates, showing the first 100')
})

test('focus moves to the next set after a per-cluster merge', async () => {
  const c = dupes()
  c.groups[1].links.push(link('d', 'https://c.com/?utm_source=z', [], ''))
  load(c)
  const user = userEvent.setup()
  render(<DuplicatesDialog open onClose={() => {}} />)
  const btns = screen.getAllByRole('button', { name: 'Merge into kept link' })
  await user.click(btns[0])
  expect(screen.getByRole('button', { name: 'Merge into kept link' })).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
})

test('empty state when no duplicates', () => {
  const c = emptyCollection()
  c.groups = [grp('G1', [link('a', 'https://a.com', [], '')])]
  load(c)
  render(<DuplicatesDialog open onClose={() => {}} />)
  expect(screen.getByText('No duplicates found')).toBeInTheDocument()
  expect(screen.getByText(/after removing tracking parameters/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Merge all' })).toBeOff()
})
