import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findLink } from '../../model/tree'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useToasts } from '../kit/toast'
import { Shell } from '../Shell'
import { SAMPLE_READ_ONLY } from '../useExternalDrop'
import { selection, useSelection } from './store'
import { tipText } from '../tooltip/testkit'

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

test('bulk Trash leaves focus on the list with the next remaining link current, never <body>', async () => {
  const user = shell([GH, RS])
  await user.click(within(bar()).getByRole('button', { name: 'Move to Trash' }))
  await waitFor(() => expect(document.activeElement).toHaveAttribute('role', 'grid'))
  expect(document.activeElement).toHaveAttribute('aria-activedescendant', expect.stringContaining(CRATES))
})

test('Ctrl+Z after a bulk Trash puts focus on the list, with the first restored card current', async () => {
  const user = shell([GH, RS])
  await user.click(within(bar()).getByRole('button', { name: 'Move to Trash' }))
  await waitFor(() => expect(document.activeElement).toHaveAttribute('role', 'grid')) // focus is on the list already
  await user.keyboard('{Control>}z{/Control}')
  expect(link(GH)).toBeDefined()
  await waitFor(() => expect(document.activeElement).toHaveAttribute('role', 'grid'))
  await waitFor(() => expect(document.activeElement).toHaveAttribute('aria-activedescendant', expect.stringContaining(GH)))
})

test('Pin follows the majority; Copy URLs and Open N work', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = shell([GH, RS])
  const write = vi.spyOn(navigator.clipboard, 'writeText') // user-event's clipboard stub
  await user.click(within(bar()).getByRole('button', { name: 'Pin 2' }))
  expect(link(GH)!.link.pinned && link(RS)!.link.pinned).toBe(true)
  expect(within(bar()).getByRole('button', { name: 'Unpin 2' })).toBeInTheDocument()
  await user.click(within(bar()).getByRole('button', { name: 'More…' }))
  await user.click(screen.getByRole('menuitem', { name: 'Copy URLs' }))
  expect(write).toHaveBeenCalledWith('https://github.com/\nhttps://doc.rust-lang.org/std/')
  await user.click(within(bar()).getByRole('button', { name: 'Open 2' }))
  expect(open).toHaveBeenCalledTimes(2)
})

test('read-only: Open and Copy work; edits are disabled with a reason, and a click says it', async () => {
  const user = shell([GH, RS], true)
  const add = within(bar()).getByRole('button', { name: 'Tags…' })
  expect(add).toHaveAttribute('aria-disabled', 'true')
  expect(tipText(add)).toEqual(SAMPLE_READ_ONLY)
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

test('Delete with a selection trashes every selected link in one step', async () => {
  const user = shell([GH, RS, CRATES])
  screen.getByRole('grid').focus()
  await user.keyboard('{Delete}')
  expect([GH, RS, CRATES].map(link)).toEqual([undefined, undefined, undefined])
  expect(status()).toHaveTextContent('Moved 3 links to Trash')
  act(() => lib().undo())
  expect([GH, RS, CRATES].every((id) => link(id))).toBe(true)
})

test('Delete with a selection in a read-only library toasts the reason', async () => {
  const user = shell([GH, RS], true)
  screen.getByRole('grid').focus()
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
  expect(within(bar()).queryByRole('button', { name: 'Tags…' })).toBeNull()
  expect(within(bar()).getByRole('button', { name: 'Clear selection' })).toBeInTheDocument()
  expect(bar()).toHaveTextContent('2 selected')
  act(() => selection.removeAll([RS])) // one selected: the pane shows the link, so the bar keeps the actions
  expect(within(bar()).getByRole('button', { name: 'Tags…' })).toBeInTheDocument()
})

test('narrow (no detail pane): the bar has the full action set', () => {
  media(false)
  shell([GH, RS])
  expect(within(bar()).getByRole('button', { name: 'Tags…' })).toBeInTheDocument()
})
