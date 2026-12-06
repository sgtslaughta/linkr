import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DuplicatesDialog } from './DuplicatesDialog'
import { Toaster } from './kit/toast'
import { useLibrary } from '../store/library'
import { emptyCollection, type Collection, type Link } from '../model/types'
import { findLink } from '../model/tree'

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
  expect(screen.getAllByText('Merged 1 duplicates').length).toBeGreaterThan(0)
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

test('empty state when no duplicates', () => {
  const c = emptyCollection()
  c.groups = [grp('G1', [link('a', 'https://a.com', [], '')])]
  load(c)
  render(<DuplicatesDialog open onClose={() => {}} />)
  expect(screen.getByText('No duplicates found')).toBeInTheDocument()
  expect(screen.getByText(/after removing tracking parameters/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Merge all' })).toBeDisabled()
})
