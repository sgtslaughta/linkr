import { act, render, screen, within } from '@testing-library/react'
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
const link = (name: string) => within(screen.getByRole('region', { name: 'Dev' })).getByRole('link', { name: new RegExp(`^${name}`) })
/** the link's row: a click there selects, the name opens */
const row = (name: string) => link(name).closest('li')!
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

function open(readOnly = false) {
  const c = structuredClone(SAMPLE)
  c.settings.view = 'start'
  act(() => {
    lib().load(c, readOnly)
    lib().select({ groupId: null, linkId: null })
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
