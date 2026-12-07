import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { groupMenu } from './groupMenuTest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useToasts } from './kit/toast'
import { addLink, findLink } from '../model/tree'
import { useTrashActions } from './useTrashActions'
import { isGroup } from '../model/trash'
import type { Group, TrashEntry } from '../model/types'
import { hoverTip, tipText } from './tooltip/testkit'

const links = (g: Group): number => g.links.length + g.groups.reduce((n, s) => n + links(s), 0)
const linkCountOf = (t: TrashEntry[]) => t.reduce((n, e) => n + (isGroup(e.item) ? links(e.item) : 1), 0)

beforeEach(() => {
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
    useToasts.setState({ items: [] })
  })
})

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const list = () => screen.getByRole('grid')
const status = () => screen.getByRole('status', { name: 'Notifications' })
const RUST_STD = /Rust std docs/

async function trashRustStd() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  await user.click(within(list()).getByRole('row', { name: RUST_STD }))
  await user.keyboard('{Delete}')
  return user
}

test('Delete moves the selected link to Trash with an Undo toast', async () => {
  const user = await trashRustStd()
  expect(within(list()).queryByRole('row', { name: RUST_STD })).toBeNull()
  expect(status()).toHaveTextContent('Moved “Rust std docs” to Trash')
  await user.click(screen.getAllByRole('button', { name: 'Undo' }).find((b) => b.closest('.toast'))!)
  expect(within(list()).getByRole('row', { name: RUST_STD })).toBeInTheDocument()
})

test('Backspace also trashes, but not while typing', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  await user.click(within(list()).getByRole('row', { name: RUST_STD }))
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'x{Backspace}')
  expect(within(list()).getByRole('row', { name: RUST_STD })).toBeInTheDocument()
  await user.click(within(list()).getByRole('row', { name: RUST_STD }))
  await user.keyboard('{Backspace}')
  expect(within(list()).queryByRole('row', { name: RUST_STD })).toBeNull()
})

test('nav Trash entry names its count and has a tooltip', async () => {
  render(<Shell />)
  expect(await hoverTip(userEvent.setup(), within(nav()).getByRole('button', { name: 'Trash, 0 items' }))).toEqual('Deleted items, kept for 30 days')
})

test('Trash view row shows name, From, days left; Restore puts it back', async () => {
  const user = await trashRustStd()
  await user.click(within(nav()).getByRole('button', { name: 'Trash, 1 item' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Trash' })).toBeInTheDocument()
  const row = screen.getByRole('row', { name: RUST_STD })
  expect(row).toHaveTextContent('Dev')
  expect(row).toHaveTextContent('in 30 days')
  expect(screen.getByRole('columnheader', { name: 'Removed' })).toBeInTheDocument()
  const restore = within(row).getByRole('button', { name: 'Restore' })
  expect(tipText(restore)).toEqual('Restore to Dev')
  await user.click(restore)
  expect(screen.queryByRole('row', { name: RUST_STD })).toBeNull()
  expect(findLink(useLibrary.getState().collection, 'l_00000002')?.group.name).toBe('Dev')
  expect(status()).toHaveTextContent('Restored “Rust std docs” to Dev')
  expect(screen.getByText('Trash is empty').closest('[tabindex="-1"]')).toHaveFocus()
})

test('after Restore, focus moves to the next row\'s Restore button', async () => {
  const user = await trashRustStd()
  await user.click(within(list()).getByRole('row', { name: /GitHub/ }))
  await user.keyboard('{Delete}')
  await user.click(within(nav()).getByRole('button', { name: 'Trash, 2 items' }))
  await user.click(within(screen.getByRole('row', { name: /GitHub/ })).getByRole('button', { name: 'Restore' }))
  expect(within(screen.getByRole('row', { name: RUST_STD })).getByRole('button', { name: 'Restore' })).toHaveFocus()
})

test('Delete only acts on the list, the page or a nav group, not on a focused button', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  await user.click(within(list()).getByRole('row', { name: RUST_STD }))
  within(nav()).getByRole('button', { name: /^Tag dev\/rust/ }).focus()
  await user.keyboard('{Delete}')
  within(nav()).getByRole('button', { name: /^Trash,/ }).focus()
  await user.keyboard('{Backspace}')
  expect(useLibrary.getState().collection.trash).toHaveLength(0)
})

test('read-only: trash and restore do nothing, without a toast', () => {
  act(() => useLibrary.setState({ readOnly: true, selection: { groupId: null, linkId: 'l_00000002' } }))
  const { trash } = useTrashActions()
  act(() => trash('l_00000002'))
  expect(useLibrary.getState().selection.linkId).toBe('l_00000002')
  expect(useToasts.getState().items).toHaveLength(0)
})

test('Trash nav entry is a toggle like the other nav items', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const t = within(nav()).getByRole('button', { name: /^Trash,/ })
  expect(t).toHaveAttribute('aria-pressed', 'false')
  await user.click(t)
  expect(t).toHaveAttribute('aria-pressed', 'true')
})

test('Delete forever confirms, then the Trash is empty', async () => {
  const user = await trashRustStd()
  await user.click(within(nav()).getByRole('button', { name: 'Trash, 1 item' }))
  await user.click(within(screen.getByRole('row', { name: RUST_STD })).getByRole('button', { name: 'Delete forever' }))
  const dlg = screen.getByRole('dialog')
  expect(dlg).toHaveTextContent('Delete “Rust std docs” forever? This can\'t be undone.')
  await user.click(within(dlg).getByRole('button', { name: 'Delete forever' }))
  expect(screen.queryByRole('row', { name: RUST_STD })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Empty Trash' })).toBeNull() // 059: nothing to empty, no button or footer
  expect(document.querySelector('.trash .ft')).toBeNull()
  expect(screen.getByText('Trash is empty')).toBeInTheDocument()
  expect(useLibrary.getState().collection.trash).toHaveLength(0)
  expect(status()).toHaveTextContent('Deleted “Rust std docs” forever')
})

test('Empty Trash confirms with the count', async () => {
  const user = await trashRustStd()
  await user.click(within(list()).getByRole('row', { name: /GitHub/ }))
  await user.keyboard('{Delete}')
  await user.click(within(nav()).getByRole('button', { name: 'Trash, 2 items' }))
  await user.click(screen.getByRole('button', { name: 'Empty Trash' }))
  const dlg = screen.getByRole('dialog')
  expect(dlg).toHaveTextContent('Delete all 2 items forever? This can\'t be undone.')
  await user.click(within(dlg).getByRole('button', { name: 'Empty Trash' }))
  expect(useLibrary.getState().collection.trash).toHaveLength(0)
  expect(status()).toHaveTextContent('Emptied Trash: 2 items')
  expect(screen.getByText('Trash is empty')).toBeInTheDocument()
})

test('every button in the Trash view has a tooltip', async () => {
  const user = await trashRustStd()
  await user.click(within(nav()).getByRole('button', { name: 'Trash, 1 item' }))
  const main = screen.getByRole('main')
  expect(within(main).getAllByRole('button').every((b) => tipText(b))).toBe(true)
})

test('trashing a group with links asks first; Cancel keeps it', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Games\b/ }))
  await groupMenu(user, 'Games', 'Move group to Trash')
  const dlg = screen.getByRole('dialog')
  expect(dlg).toHaveTextContent('Move “Games” and its 1 link to Trash?')
  await user.click(within(dlg).getByRole('button', { name: 'Cancel' }))
  expect(within(nav()).getByRole('treeitem', { name: /^Games\b/ })).toBeInTheDocument()
  await groupMenu(user, 'Games', 'Move group to Trash')
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Move to Trash' }))
  expect(within(nav()).queryByRole('treeitem', { name: /^Games\b/ })).toBeNull()
  expect(status()).toHaveTextContent('Moved “Games” to Trash')
})

test('read-only: Trash buttons are disabled with the read-only title', async () => {
  const user = await trashRustStd()
  act(() => useLibrary.setState({ readOnly: true }))
  await user.click(within(nav()).getByRole('button', { name: 'Trash, 1 item' }))
  const main = screen.getByRole('main')
  for (const b of within(main).getAllByRole('button')) {
    expect(b).toBeOff()
    expect(tipText(b)).toMatch(/read-only/i)
  }
})

test('restore drops a short name that a live link took meanwhile, in one undo step', async () => {
  const user = await trashRustStd()
  act(() => useLibrary.getState().edit((d) => void addLink(d, d.groups[1].id, { url: 'https://example.com/', title: 'Taker', short: 'rs' })))
  await user.click(within(nav()).getByRole('button', { name: 'Trash, 1 item' }))
  await user.click(within(screen.getByRole('row', { name: RUST_STD })).getByRole('button', { name: 'Restore' }))
  const restored = findLink(useLibrary.getState().collection, 'l_00000002')!.link
  expect(restored.short).toBeUndefined()
  expect(restored.url).toBe('https://doc.rust-lang.org/std/')
  expect(status()).toHaveTextContent('Restored “Rust std docs” to Dev. Short name “rs” was already taken, so it was removed.')
  act(() => useLibrary.getState().undo())
  expect(useLibrary.getState().collection.trash[0].item.short).toBe('rs')
})

test('Empty Trash names the link count when groups hold more links than entries', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Games\b/ }))
  await groupMenu(user, 'Games', 'Move group to Trash')
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Move to Trash' }))
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  await groupMenu(user, 'Dev', 'Move group to Trash')
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Move to Trash' }))
  await user.click(within(nav()).getByRole('button', { name: 'Trash, 2 items' }))
  await user.click(screen.getByRole('button', { name: 'Empty Trash' }))
  const m = linkCountOf(useLibrary.getState().collection.trash)
  expect(screen.getByRole('dialog')).toHaveTextContent(`Delete all 2 items (${m} links) forever? This can't be undone.`)
})

test('load purges entries older than 30 days without an undo step', () => {
  const c = structuredClone(SAMPLE)
  const old = new Date(Date.now() - 31 * 86_400_000).toISOString()
  const kept = new Date(Date.now() - 29 * 86_400_000).toISOString()
  const [a, b] = c.groups[1].links.splice(0, 2)
  c.trash = [
    { item: a, from: c.groups[1].id, deleted: old },
    { item: b, from: c.groups[1].id, deleted: kept },
  ]
  act(() => useLibrary.getState().load(c))
  expect(useLibrary.getState().collection.trash.map((e) => e.item.id)).toEqual([b.id])
  expect(useLibrary.getState().canUndo).toBe(false)
})
