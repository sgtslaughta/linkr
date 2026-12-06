import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findLink } from '../../model/tree'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useToasts } from '../kit/toast'
import { Shell } from '../Shell'
import { SAMPLE_READ_ONLY } from '../useExternalDrop'
import { selection, useSelection } from './store'

const DEV = 'g_00000002'
const GAMES = 'g_00000006'
const GH = 'l_00000001' // dev/rust
const RS = 'l_00000002' // dev/rust, reference
const CRATES = 'l_00000003' // dev/rust
const lib = () => useLibrary.getState()
const link = (id: string) => findLink(lib().collection, id)
const bar = () => screen.getByRole('toolbar', { name: 'Bulk actions' })
const status = () => screen.getByRole('status', { name: 'Notifications' })
const undoToast = () => screen.getAllByRole('button', { name: 'Undo' }).find((b) => b.closest('.toast'))!

function shell(pick: string[], readOnly = false) {
  act(() => {
    lib().load(structuredClone(SAMPLE), readOnly)
    lib().select({ groupId: DEV, linkId: null })
  })
  render(<Shell />)
  act(() => selection.addAll(pick))
  return userEvent.setup()
}

afterEach(() => {
  vi.restoreAllMocks()
  delete (window as { matchMedia?: unknown }).matchMedia
})
beforeEach(() => {
  act(() => selection.clear())
  useToasts.setState({ items: [] })
})

test('Add tag: one edit, one undo step, one toast', async () => {
  const user = shell([GH, RS])
  await user.click(within(bar()).getByRole('button', { name: 'Add tag…' }))
  const dlg = screen.getByRole('dialog', { name: 'Add a tag to 2 links' })
  await user.type(within(dlg).getByRole('combobox', { name: 'Tag' }), 'work')
  await user.click(within(dlg).getByRole('button', { name: 'Add tag' }))
  expect(link(GH)!.link.tags).toContain('work')
  expect(link(RS)!.link.tags).toContain('work')
  expect(status()).toHaveTextContent('Tagged 2 links with work')
  await user.click(undoToast())
  expect(link(GH)!.link.tags).not.toContain('work')
  expect(link(RS)!.link.tags).not.toContain('work')
})

test('Remove tag offers only tags in the selection, as one undo step', async () => {
  const user = shell([GH, RS])
  await user.click(within(bar()).getByRole('button', { name: 'Remove tag…' }))
  const dlg = screen.getByRole('dialog', { name: 'Remove a tag from 2 links' })
  const opts = within(dlg).getAllByRole('button', { name: /^Remove / }).map((b) => b.textContent)
  expect(opts).toEqual(['Remove dev/rust (2)', 'Remove reference (1)'])
  await user.click(within(dlg).getByRole('button', { name: /^Remove dev\/rust/ }))
  expect(link(GH)!.link.tags ?? []).toEqual([])
  expect(link(RS)!.link.tags).toEqual(['reference'])
  expect(status()).toHaveTextContent('Removed dev/rust from 2 links')
  act(() => lib().undo())
  expect(link(GH)!.link.tags).toEqual(['dev/rust'])
  expect(link(RS)!.link.tags).toEqual(['dev/rust', 'reference'])
})

test('Move to… moves every selected link in one step', async () => {
  const user = shell([GH, CRATES])
  await user.click(within(bar()).getByRole('button', { name: 'Move to…' }))
  const dlg = screen.getByRole('dialog', { name: 'Move 2 links to…' })
  await user.click(within(dlg).getByRole('treeitem', { name: /Games/ }))
  await user.click(within(dlg).getByRole('button', { name: 'Move' }))
  expect(link(GH)!.group.id).toBe(GAMES)
  expect(link(CRATES)!.group.id).toBe(GAMES)
  expect(status()).toHaveTextContent('Moved 2 links to Games')
  act(() => lib().undo())
  expect(link(GH)!.group.id).toBe(DEV)
  expect(link(CRATES)!.group.id).toBe(DEV)
})

test('Move to Trash is one step with Undo; the selection drops the trashed ids', async () => {
  const user = shell([GH, RS])
  await user.click(within(bar()).getByRole('button', { name: 'Move to Trash' }))
  expect(link(GH)).toBeUndefined()
  expect(link(RS)).toBeUndefined()
  expect(useSelection.getState().ids.size).toBe(0)
  expect(status()).toHaveTextContent('Moved 2 links to Trash')
  await user.click(undoToast())
  expect(link(GH)).toBeDefined()
  expect(link(RS)).toBeDefined()
})

test('Pin follows the majority; Copy URLs and Open N work', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = shell([GH, RS])
  const write = vi.spyOn(navigator.clipboard, 'writeText') // user-event's clipboard stub
  await user.click(within(bar()).getByRole('button', { name: 'Pin 2' }))
  expect(link(GH)!.link.pinned && link(RS)!.link.pinned).toBe(true)
  expect(within(bar()).getByRole('button', { name: 'Unpin 2' })).toBeInTheDocument()
  await user.click(within(bar()).getByRole('button', { name: 'Copy URLs' }))
  expect(write).toHaveBeenCalledWith('https://github.com/\nhttps://doc.rust-lang.org/std/')
  await user.click(within(bar()).getByRole('button', { name: 'Open 2' }))
  expect(open).toHaveBeenCalledTimes(2)
})

test('read-only: Open and Copy work; edits are disabled with a reason, and a click says it', async () => {
  const user = shell([GH, RS], true)
  const add = within(bar()).getByRole('button', { name: 'Add tag…' })
  expect(add).toHaveAttribute('aria-disabled', 'true')
  expect(add).toHaveAttribute('title', SAMPLE_READ_ONLY)
  expect(within(bar()).getByRole('button', { name: 'Open 2' })).not.toHaveAttribute('aria-disabled')
  await user.click(add)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(status()).toHaveTextContent(SAMPLE_READ_ONLY)
})

test('with two or more selected, the detail pane sums them up', () => {
  shell([GH, RS, 'l_0000000k']) // Rust Playground, in Dev › Rust
  const pane = screen.getByRole('complementary', { name: 'Selection' })
  expect(pane).toHaveTextContent('3 links')
  expect(pane).toHaveTextContent('dev/rust') // shared by all three
  expect(pane).toHaveTextContent('2 groups')
  expect(within(pane).getByRole('button', { name: 'Move to Trash' })).toBeInTheDocument()
})

test('narrow bars fold the less-used actions into More', async () => {
  const user = shell([GH, RS])
  await user.click(within(bar()).getByRole('button', { name: 'More bulk actions' }))
  const menu = screen.getByRole('menu', { name: 'More bulk actions' })
  expect(within(menu).getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Remove tag…', 'Pin 2', 'Copy URLs'])
})

test('Add tag splits a comma list like the link form: trimmed, no empties, no repeats', async () => {
  const user = shell([GH, CRATES])
  await user.click(within(bar()).getByRole('button', { name: 'Add tag…' }))
  await user.type(screen.getByRole('combobox', { name: 'Tag' }), ' work , dev/rust,,work ')
  await user.click(screen.getByRole('button', { name: 'Add tag' }))
  expect(link(GH)!.link.tags).toEqual(['dev/rust', 'work'])
  expect(link(CRATES)!.link.tags).toEqual(['dev/rust', 'work'])
  expect(status()).toHaveTextContent('Tagged 2 links with work, dev/rust')
  act(() => lib().undo())
  expect(link(GH)!.link.tags).toEqual(['dev/rust'])
})

test('Delete with a selection trashes every selected link in one step', async () => {
  const user = shell([GH, RS, CRATES])
  screen.getByRole('listbox').focus()
  await user.keyboard('{Delete}')
  expect([GH, RS, CRATES].map(link)).toEqual([undefined, undefined, undefined])
  expect(status()).toHaveTextContent('Moved 3 links to Trash')
  act(() => lib().undo())
  expect([GH, RS, CRATES].every((id) => link(id))).toBe(true)
})

test('Delete with a selection in a read-only library toasts the reason', async () => {
  const user = shell([GH, RS], true)
  screen.getByRole('listbox').focus()
  await user.keyboard('{Delete}')
  expect(link(GH)).toBeDefined()
  expect(status()).toHaveTextContent(SAMPLE_READ_ONLY)
})

test('the bar tells links in other groups from links hidden by filters; Open counts only safe URLs', () => {
  shell([GH, 'l_0000000k'])
  expect(bar()).toHaveTextContent('2 selected · 1 in other groups')
  act(() => lib().edit((d) => void (findLink(d, GH)!.link.url = 'javascript:alert(1)')))
  expect(within(bar()).getByRole('button', { name: 'Open 1' })).toBeInTheDocument()
})

/** jsdom has no matchMedia: `wide` reports the detail pane's breakpoint as met. */
function media(wide: boolean) {
  window.matchMedia = ((q: string) => ({ matches: wide && /min-width/.test(q), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList) as typeof window.matchMedia
}

test('the bar sits below the header: header controls stay reachable with a selection', async () => {
  const user = shell([GH, RS])
  const header = document.querySelector('.mh')!
  expect(header.contains(bar())).toBe(false)
  expect(header.compareDocumentPosition(bar()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await user.click(screen.getByRole('radio', { name: 'Table' }))
  expect(screen.getByRole('grid')).toBeInTheDocument()
  expect(bar()).toHaveTextContent('2 selected')
  expect(useSelection.getState().ids.size).toBe(2)
})

test('wide with the Selection pane: a slim bar (count + clear); one selected keeps the actions', () => {
  media(true)
  shell([GH, RS])
  expect(screen.getByRole('complementary', { name: 'Selection' })).toBeInTheDocument()
  expect(within(bar()).queryByRole('button', { name: 'Add tag…' })).toBeNull()
  expect(within(bar()).getByRole('button', { name: 'Clear selection' })).toBeInTheDocument()
  expect(bar()).toHaveTextContent('2 selected')
  act(() => selection.removeAll([RS])) // one selected: the pane shows the link, so the bar keeps the actions
  expect(within(bar()).getByRole('button', { name: 'Add tag…' })).toBeInTheDocument()
})

test('narrow (no detail pane): the bar has the full action set', () => {
  media(false)
  shell([GH, RS])
  expect(within(bar()).getByRole('button', { name: 'Add tag…' })).toBeInTheDocument()
})
