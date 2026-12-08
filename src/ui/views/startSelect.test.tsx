import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findGroup, findLink } from '../../model/tree'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useViewPrefs } from '../../views/viewPrefs'
import { isDragging, onDragEnd, PINNED } from '../Dnd'
import { useToasts } from '../kit/toast'
import { useSelection } from '../selection/store'
import { Shell } from '../Shell'

const l = (n: number) => `l_${n.toString(36).padStart(8, '0')}`
const g = (n: number) => `g_${n.toString(36).padStart(8, '0')}`
const lib = () => useLibrary.getState()
const groupOf = (id: string) => findLink(lib().collection, id)?.group.name
const devIds = () => findGroup(lib().collection, g(2))!.links.map((x) => x.id)
const link = (name: string, col = 'Dev') => within(screen.getByRole('region', { name: col })).getByRole('link', { name: new RegExp(`^${name}`) })
/** the link's row: a click there selects, the name opens */
const row = (name: string, col?: string) => link(name, col).closest('li')!
const bar = () => screen.getByRole('toolbar', { name: 'Bulk actions' })

// jsdom has no layout: columns 250px apart, their links stacked 32px apart under a 40px header
const rect = (top: number, left: number, width: number, height: number) => ({ top, left, width, height, bottom: top + height, right: left + width, x: left, y: top, toJSON: () => ({}) }) as DOMRect
function layout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function at(this: Element): DOMRect {
    // the drag chip starts on the dragged (focused) link, as dnd-kit places it in a browser
    if (this.matches('.drag-chip') && document.activeElement) return at.call(document.activeElement)
    const cols = [...document.querySelectorAll('.start-col')]
    if (cols.includes(this)) return rect(0, cols.indexOf(this) * 250, 240, 600)
    const row = this.closest('.start-link')
    const col = row?.closest('.start-col')
    if (row && col) return rect(40 + [...col.querySelectorAll('.start-link')].indexOf(row) * 32, cols.indexOf(col) * 250, 240, 32)
    return rect(-1000, -1000, 1, 1)
  })
}

function open(readOnly = false, groupId: string | null = null) {
  const c = structuredClone(SAMPLE)
  c.settings.view = 'start'
  act(() => {
    lib().load(c, readOnly)
    lib().select({ groupId, linkId: null })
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
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test('Ctrl+click two links: the bulk bar says 2 selected, both say so, nothing opens', async () => {
  const win = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = open()
  await user.keyboard('{Control>}')
  await user.click(row('GitHub'))
  await user.click(row('Rust std docs'))
  await user.keyboard('{/Control}')
  expect(bar()).toHaveTextContent('2 selected')
  expect(link('GitHub')).toHaveAttribute('aria-description', 'selected')
  expect(link('crates.io')).not.toHaveAttribute('aria-description')
  expect(win).not.toHaveBeenCalled()
})

test('Shift+click selects the range in column order', async () => {
  const user = open()
  await user.keyboard('{Control>}')
  await user.click(row('GitHub'))
  await user.keyboard('{/Control}{Shift>}')
  await user.click(row('MDN Web Docs'))
  await user.keyboard('{/Shift}')
  expect([...useSelection.getState().ids].sort()).toEqual([l(1), l(2), l(3), l(4)])
  expect(bar()).toHaveTextContent('4 selected')
})

test('a click on the name opens the link; elsewhere on the row shows it in the detail pane, never opens', async () => {
  const win = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = open()
  await user.click(row('Vite'))
  expect(win).not.toHaveBeenCalled()
  expect(lib().selection.linkId).toBe(l(5))
  expect(link('Vite')).toHaveAttribute('aria-current', 'true')
  expect(screen.getByRole('heading', { name: 'Vite', level: 2 })).toBeInTheDocument()
  await user.click(link('GitHub'))
  expect(win).toHaveBeenCalledWith('https://github.com/', '_blank', 'noopener,noreferrer')
})

test('a plain row click clears a multi-selection; Enter on the focused name opens it', async () => {
  const win = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = open()
  act(() => useSelection.setState({ ids: new Set([l(1), l(2)]), anchor: l(1) }))
  await user.click(row('Vite'))
  expect(useSelection.getState().ids.size).toBe(0)
  link('Tailwind CSS').focus()
  await user.keyboard('{Enter}')
  expect(win).toHaveBeenCalledWith('https://tailwindcss.com/', '_blank', 'noopener,noreferrer')
})

test('Space on the focused list toggles the j/k link', async () => {
  const user = open()
  screen.getByRole('main').focus()
  await user.keyboard('j')
  const id = lib().selection.linkId!
  await user.keyboard(' ')
  expect([...useSelection.getState().ids]).toEqual([id])
})

test('keyboard: a selection dragged onto another column moves both there, as one undo', async () => {
  layout()
  const user = open()
  act(() => useSelection.setState({ ids: new Set([l(1), l(2)]), anchor: l(1) }))
  const before = lib().rev
  link('GitHub').focus()
  await user.keyboard(' ')
  expect(isDragging()).toBe(true)
  await user.keyboard('{ArrowRight}')
  await user.keyboard(' ')
  expect([groupOf(l(1)), groupOf(l(2))]).toEqual(['Games', 'Games'])
  expect(lib().rev).toBe(before + 1)
})

test('keyboard: a link reorders within its column', async () => {
  layout()
  const user = open()
  link('crates.io').focus()
  await user.keyboard(' ')
  await user.keyboard('{ArrowUp}')
  await user.keyboard('{ArrowUp}')
  await user.keyboard(' ')
  expect(groupOf(l(3))).toBe('Dev')
  expect(devIds().indexOf(l(3))).toBe(0)
})

test('a column is its group: a drop there moves the link; the Pinned column changes nothing', () => {
  open()
  act(() => onDragEnd({ active: { id: l(1) }, over: { id: `group:${g(6)}@start` } }))
  expect(groupOf(l(1))).toBe('Games')
  act(() => onDragEnd({ active: { id: `${l(2)}@pin` }, over: { id: `group:${g(7)}@start` } }))
  expect(groupOf(l(2))).toBe('Reading')
  const rev = lib().rev
  act(() => onDragEnd({ active: { id: l(3) }, over: { id: PINNED } }))
  expect(lib().rev).toBe(rev)
  expect(useToasts.getState().items.map((t) => t.message).join()).toMatch(/Pinned links follow/)
})

test('read-only: links are not draggable', async () => {
  const user = open(true)
  const a = link('GitHub')
  expect(a).not.toHaveAttribute('aria-describedby')
  expect(a).not.toHaveAttribute('draggable')
  a.focus()
  await user.keyboard(' ')
  expect(isDragging()).toBe(false)
})

const ids = (gid: string) => findGroup(lib().collection, gid)!.links.map((x) => x.id)
const toasts = () => useToasts.getState().items.map((t) => t.message)

test('a link dropped on its own column stays put, even from a subgroup: "Already in"', () => {
  open()
  const rev = lib().rev
  act(() => onDragEnd({ active: { id: l(40) }, over: { id: `group:${g(2)}@start` } }))
  expect(groupOf(l(40))).toBe('Frontend')
  act(() => useSelection.setState({ ids: new Set([l(1), l(40)]), anchor: l(1) }))
  act(() => onDragEnd({ active: { id: l(1) }, over: { id: `group:${g(2)}@start` } }))
  expect(lib().rev).toBe(rev)
  expect(toasts()).toContain('Already in Dev')
})

test("a group's own-links column (In Dev) takes a subgroup's link up to the group", () => {
  open(false, g(2))
  act(() => onDragEnd({ active: { id: l(30) }, over: { id: `group:${g(2)}@in` } }))
  expect(groupOf(l(30))).toBe('Dev')
})

test('a selection keeps the screen order when dropped as a block, in its own column and from subgroup columns', async () => {
  open()
  act(() => useSelection.setState({ ids: new Set([l(3), l(1)]), anchor: l(3) }))
  act(() => onDragEnd({ active: { id: l(1) }, over: { id: l(5) } }))
  expect(ids(g(2)).slice(0, 5)).toEqual([l(2), l(4), l(5), l(1), l(3)])
  document.body.replaceChildren()
  const user = open(false, g(2))
  await user.keyboard('{Control>}')
  await user.click(row('web.dev', 'Frontend'))
  await user.click(row('React', 'Frontend'))
  await user.keyboard('{/Control}')
  act(() => onDragEnd({ active: { id: l(40) }, over: { id: l(30) } }))
  expect(ids(g(3))).toEqual([l(40), l(41), l(30), l(31)])
})

test('in a group: Ctrl+A takes the subgroup columns too, and a row there shows in the detail pane', async () => {
  const user = open(false, g(2))
  await user.click(row('docs.rs', 'Rust'))
  expect(lib().selection.linkId).toBe(l(31))
  screen.getByRole('main').focus()
  await user.keyboard('{Control>}a{/Control}')
  expect(useSelection.getState().ids.has(l(30))).toBe(true)
  expect(useSelection.getState().ids.has(l(1))).toBe(true)
})

test("a selection dragged from the Pinned column carries all of it", () => {
  open()
  act(() => useSelection.setState({ ids: new Set([l(1), l(2)]), anchor: l(1) }))
  act(() => onDragEnd({ active: { id: `${l(1)}@pin` }, over: { id: `group:${g(6)}` } }))
  expect([groupOf(l(1)), groupOf(l(2))]).toEqual(['Games', 'Games'])
})

test('keyboard: Escape cancels a drag (nothing moves), and the click right after it never opens the link', async () => {
  layout()
  // "right after" is a 250 ms wall-clock window (justDragged): freeze Date so a loaded machine can't outlast it
  vi.useFakeTimers({ toFake: ['Date'] })
  const win = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = open()
  link('GitHub').focus()
  await user.keyboard(' ')
  await user.keyboard('{ArrowRight}')
  await user.keyboard('{Escape}')
  expect(isDragging()).toBe(false)
  expect(groupOf(l(1))).toBe('Dev')
  await user.click(link('GitHub'))
  expect(win).not.toHaveBeenCalled()
})

/** A mouse drag of the row at `from` (viewport point) to `to`, through dnd-kit's MouseSensor. */
function mouseDrag(el: Element, from: [number, number], to: [number, number]) {
  act(() => void fireEvent.mouseDown(el, { button: 0, clientX: from[0], clientY: from[1] }))
  act(() => void fireEvent.mouseMove(document, { clientX: from[0] + 10, clientY: from[1] }))
  act(() => void fireEvent.mouseMove(document, { clientX: to[0], clientY: to[1] }))
  act(() => void fireEvent.mouseUp(document, { clientX: to[0], clientY: to[1] }))
}

test("mouse: the blank part of a link's own column is that column (its own drop id, not the nav's): Already in", () => {
  layout()
  open()
  // docs.rs (Dev / Rust) is the 12th row of the Dev column: 40 + 11 × 32
  mouseDrag(row('docs.rs'), [300, 400], [300, 590])
  expect(groupOf(l(31))).toBe('Rust')
  expect(toasts()).toContain('Already in Dev')
})

test('mouse: a drop off every target cancels', () => {
  layout()
  open()
  const rev = lib().rev
  mouseDrag(row('GitHub'), [300, 50], [5000, 5000])
  expect(lib().rev).toBe(rev)
  expect(isDragging()).toBe(false)
})

test('Shift+click ranges over the links on screen only (not behind "Show n more")', async () => {
  const user = open()
  const T = '2026-03-02T10:00:00.000Z'
  // Dev gets 13 links of its own: 12 show, x2 waits behind "Show 1 more"
  act(() => lib().edit((d) => void findGroup(d, g(2))!.links.push(...[0, 1, 2].map((i) => ({ id: `x${i}`, url: `https://x.com/${i}`, title: `X ${i}`, added: T, updated: T })))))
  await user.keyboard('{Control>}')
  await user.click(row('GitHub'))
  await user.keyboard('{/Control}{Shift>}')
  await user.click(row('itch.io', 'Games'))
  await user.keyboard('{/Shift}')
  const sel = useSelection.getState().ids
  expect(sel.size).toBe(18) // Dev's 12 own on screen, its sections' 5, then Games' one
  expect(sel.has('x2')).toBe(false)
  expect(sel.has(l(40))).toBe(true)
  expect(sel.has(l(60))).toBe(true)
})

test('j/k walk the screen column by column, from a clicked row', async () => {
  const user = open(false, g(2))
  await user.click(row('React', 'Frontend'))
  screen.getByRole('main').focus()
  await user.keyboard('j')
  expect(lib().selection.linkId).toBe(l(41))
  await user.keyboard('j')
  expect(lib().selection.linkId).toBe(l(50)) // Infra's Cloudflare, the next column
  await user.keyboard('{Shift>}K{/Shift}')
  expect([...useSelection.getState().ids].sort()).toEqual([l(41), l(50)])
})

test('mouse: a subgroup link dropped on the In <group> column moves up into the group', () => {
  layout()
  open(false, g(2))
  // docs.rs: the Rust column (2nd), 2nd row; In Dev is the 1st column, blank below its 10 links
  mouseDrag(row('docs.rs', 'Rust'), [300, 80], [100, 590])
  expect(groupOf(l(31))).toBe('Dev')
})
