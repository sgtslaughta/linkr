import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findGroup, findLink } from '../../model/tree'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useViewPrefs } from '../../views/viewPrefs'
import { isDragging, onDragEnd } from '../Dnd'
import { useToasts } from '../kit/toast'
import { useSelection } from '../selection/store'
import { Shell } from '../Shell'

const l = (n: number) => `l_${n.toString(36).padStart(8, '0')}`
const g = (n: number) => `g_${n.toString(36).padStart(8, '0')}`
const DEV = g(2)
const lib = () => useLibrary.getState()
const groupOf = (id: string) => findLink(lib().collection, id)?.group.name
const kids = (id: string) => findGroup(lib().collection, id)!.groups.map((x) => x.name)
const opt = (list: string, name: string) => within(screen.getByRole('listbox', { name: list })).getByRole('option', { name: new RegExp(`^${name}`) })
const sel = () => [...useSelection.getState().ids].sort()
const toasts = () => useToasts.getState().items.map((t) => t.message).join(' | ')

// jsdom has no layout: columns 250px apart, options stacked 32px apart
const rect = (top: number, left: number, width: number, height: number) => ({ top, left, width, height, bottom: top + height, right: left + width, x: left, y: top, toJSON: () => ({}) }) as DOMRect
function layout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function at(this: Element): DOMRect {
    // the drag chip starts on the dragged item (its grip or itself has focus), as dnd-kit places it in a browser
    if (this.matches('.drag-chip') && document.activeElement) return at.call(document.activeElement)
    const item = this.closest('.miller-item')
    if (!item) return rect(-1000, -1000, 1, 1)
    const cols = [...document.querySelectorAll('.miller-col')]
    const col = item.closest('.miller-col')!
    return rect([...col.querySelectorAll('.miller-item')].indexOf(item) * 32, cols.indexOf(col) * 250, 240, 32)
  })
}

function open(readOnly = false) {
  const c = structuredClone(SAMPLE)
  c.settings.view = 'miller'
  act(() => {
    lib().load(c, readOnly)
    lib().select({ groupId: DEV, linkId: null })
    useSelection.setState({ ids: new Set(), anchor: null })
  })
  render(<Shell />)
  return userEvent.setup()
}

beforeEach(() => {
  localStorage.clear()
  useViewPrefs.setState({ cache: {} })
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => vi.restoreAllMocks())

test('Ctrl+click two links: the bulk bar says 2 selected, and both are aria-selected', async () => {
  const user = open()
  await user.keyboard('{Control>}')
  await user.click(opt('Dev', 'GitHub'))
  await user.click(opt('Dev', 'Rust std docs'))
  await user.keyboard('{/Control}')
  expect(screen.getByRole('toolbar', { name: 'Bulk actions' })).toHaveTextContent('2 selected')
  expect(opt('Dev', 'GitHub')).toHaveAttribute('aria-selected', 'true')
  expect(opt('Dev', 'crates.io')).toHaveAttribute('aria-selected', 'false')
})

test('Shift+click selects the range; a plain click selects the one link', async () => {
  const user = open()
  await user.keyboard('{Control>}')
  await user.click(opt('Dev', 'GitHub'))
  await user.keyboard('{/Control}{Shift>}')
  await user.click(opt('Dev', 'crates.io'))
  await user.keyboard('{/Shift}')
  expect(sel()).toEqual([l(1), l(2), l(3)])
  await user.click(opt('Dev', 'Vite'))
  expect(sel()).toEqual([])
  expect(lib().selection.linkId).toBe(l(5))
})

test('keys: Space toggles the focused link, Shift+ArrowDown extends and focus follows', async () => {
  const user = open()
  await user.click(opt('Dev', 'GitHub'))
  await user.keyboard(' ')
  expect(sel()).toEqual([l(1)])
  await user.keyboard('{Shift>}{ArrowDown}{/Shift}')
  expect(sel()).toEqual([l(1), l(2)])
  expect(opt('Dev', 'Rust std docs')).toHaveFocus()
})

test('keyboard: a selection dragged onto a group in another column moves both, as one undo', async () => {
  layout()
  const user = open()
  act(() => useSelection.setState({ ids: new Set([l(1), l(2)]), anchor: l(1) }))
  const before = lib().rev
  screen.getByRole('button', { name: 'Drag GitHub' }).focus()
  await user.keyboard(' ')
  expect(isDragging()).toBe(true)
  await user.keyboard('{ArrowLeft}')
  await user.keyboard(' ')
  expect([groupOf(l(1)), groupOf(l(2))]).toEqual(['Reading', 'Reading'])
  expect(lib().rev).toBe(before + 1)
})

test('keyboard: a link reorders within the links column', async () => {
  layout()
  const user = open()
  screen.getByRole('button', { name: 'Drag crates.io' }).focus()
  await user.keyboard(' ')
  await user.keyboard('{ArrowUp}')
  await user.keyboard(' ')
  expect(findGroup(lib().collection, DEV)!.links.map((x) => x.id).indexOf(l(3))).toBe(1)
})

test('keyboard: a group dropped on a group in another column nests there', async () => {
  layout()
  const user = open()
  opt('Dev', 'Rust$').focus()
  await user.keyboard(' ')
  expect(isDragging()).toBe(true)
  await user.keyboard('{ArrowLeft}')
  await user.keyboard(' ')
  expect(kids(g(1))).toEqual(['Rust'])
  expect(kids(DEV)).toEqual(['Frontend', 'Infra'])
})

test('groups: a sibling drop reorders; never into its own descendant', () => {
  open()
  act(() => onDragEnd({ active: { id: `group:${g(4)}@miller` }, over: { id: `group:${g(3)}@miller` } }))
  expect(kids(DEV)).toEqual(['Frontend', 'Rust', 'Infra'])
  const rev = lib().rev
  act(() => onDragEnd({ active: { id: `group:${DEV}@miller` }, over: { id: `group:${g(3)}@miller` } }))
  expect(lib().rev).toBe(rev)
  expect(toasts()).toMatch(/into itself/)
  // the nav's copy of a group dropped on the Columns copy: nothing to do
  act(() => onDragEnd({ active: { id: `group:${g(3)}` }, over: { id: `group:${g(3)}@miller` } }))
  expect(lib().rev).toBe(rev)
})

test('read-only: groups do not drag, a link grip explains', async () => {
  const user = open(true)
  const rust = opt('Dev', 'Rust$')
  expect(rust).not.toHaveAttribute('aria-describedby')
  rust.focus()
  await user.keyboard(' ')
  expect(isDragging()).toBe(false)
  screen.getByRole('button', { name: 'Drag GitHub' }).focus()
  await user.keyboard(' ')
  expect(isDragging()).toBe(false)
  expect(toasts()).toMatch(/can't be changed|read-only/i)
})

test('a selection dropped on a link in its own column lands as a block, in screen order', () => {
  open()
  act(() => useSelection.setState({ ids: new Set([l(3), l(1)]), anchor: l(3) }))
  act(() => onDragEnd({ active: { id: l(1) }, over: { id: l(5) } }))
  expect(findGroup(lib().collection, DEV)!.links.slice(0, 5).map((x) => x.id)).toEqual([l(2), l(4), l(5), l(1), l(3)])
})

test('keyboard drag of a group: arrows belong to the drag, not the columns; the nav copy stays still', async () => {
  layout()
  const user = open()
  opt('Dev', 'Rust$').focus()
  await user.keyboard(' ')
  // one dnd-kit id per item: only the Columns copy is the one being dragged
  expect(opt('Dev', 'Rust$')).toHaveClass('dragging')
  expect(screen.getByRole('treeitem', { name: /^Rust,/ })).not.toHaveClass('dragging')
  await user.keyboard('{ArrowDown}')
  await user.keyboard('{Escape}')
  expect(lib().selection.groupId).toBe(DEV)
  expect(kids(DEV)).toEqual(['Rust', 'Frontend', 'Infra'])
})
