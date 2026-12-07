import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findLink } from '../../model/tree'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useViewPrefs } from '../../views/viewPrefs'
import { useSelection } from '../selection/store'
import { chipAtCursor } from '../Dnd'
import { Shell } from '../Shell'
import { setTable } from './tableState'

const l = (n: number) => `l_${n.toString(36).padStart(8, '0')}`
const lib = () => useLibrary.getState()
const groupOf = (id: string) => findLink(lib().collection, id)?.group.name

// jsdom has no layout: the nav's groups stack down the left, the table's rows down the right
const rect = (top: number, left: number, width: number, height: number) => ({ top, left, width, height, bottom: top + height, right: left + width, x: left, y: top, toJSON: () => ({}) }) as DOMRect
function layout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const groups = [...document.querySelectorAll('[role=treeitem]')]
    const rows = [...document.querySelectorAll('tbody tr[role=row]')]
    if (groups.includes(this)) return rect(100 + groups.indexOf(this) * 30, 0, 240, 30)
    if (rows.includes(this)) return rect(100 + rows.indexOf(this) * 32, 300, 800, 32)
    // dnd-kit starts the overlay on the dragged row (the first, in the mouse test)
    if (this.matches('.drag-chip')) return rect(100, 300, 140, 36)
    return rect(-1000, -1000, 1, 1)
  })
}

beforeEach(() => {
  localStorage.clear()
  useViewPrefs.setState({ cache: {} })
  Element.prototype.scrollIntoView = vi.fn()
  const c = structuredClone(SAMPLE)
  c.settings.view = 'table'
  act(() => {
    lib().load(c)
    lib().select({ groupId: 'g_00000002', linkId: null })
    useSelection.setState({ ids: new Set(), anchor: null })
    setTable((t) => ({ ...t, sort: undefined, filters: undefined }))
  })
})
afterEach(() => vi.restoreAllMocks())

/** Space on the row's grip, ArrowLeft to the nav, ArrowDown `steps` groups, Space drops. */
async function dragToNav(title: string, steps: number) {
  layout()
  render(<Shell />)
  const user = userEvent.setup()
  screen.getByRole('button', { name: `Drag ${title}` }).focus()
  await user.keyboard(' ')
  await user.keyboard('{ArrowLeft}')
  for (let i = 0; i < steps; i++) await user.keyboard('{ArrowDown}')
  await user.keyboard(' ')
}

test('keyboard: a table row dropped on a sidebar group moves there', async () => {
  await dragToNav('GitHub', 0)
  expect(groupOf(l(1))).not.toBe('Dev')
})

test('keyboard: a selection of two dropped on a sidebar group moves both', async () => {
  act(() => useSelection.setState({ ids: new Set([l(1), l(2)]), anchor: l(1) }))
  await dragToNav('GitHub', 0)
  const to = groupOf(l(1))
  expect(to).not.toBe('Dev')
  expect(groupOf(l(2))).toBe(to)
})

test('the drag chip sits at the pointer, wherever a wide row was grabbed (else it trails off the screen)', () => {
  const draggingNodeRect = { top: 248, left: 280, width: 140, height: 36, bottom: 284, right: 420 }
  const activatorEvent = new MouseEvent('mousedown', { clientX: 1040, clientY: 260 })
  const at = chipAtCursor({ activatorEvent, draggingNodeRect, transform: { x: -1000, y: 95, scaleX: 1, scaleY: 1 } } as unknown as Parameters<typeof chipAtCursor>[0])
  // the pointer is now at (40, 355): the chip's corner just below-right of it
  expect(280 + at.x).toBe(40 + 12)
  expect(248 + at.y).toBe(355 + 12)
  const key = { activatorEvent: new KeyboardEvent('keydown'), draggingNodeRect, transform: { x: 5, y: 6, scaleX: 1, scaleY: 1 } }
  expect(chipAtCursor(key as unknown as Parameters<typeof chipAtCursor>[0])).toEqual(key.transform)
})

test('mouse: the chip a wide row drags is drawn at the pointer, not at the row\'s far-left corner', () => {
  layout()
  render(<Shell />)
  const row = screen.getAllByRole('row').find((r) => r.matches('tbody tr'))!
  act(() => void fireEvent.mouseDown(row, { button: 0, clientX: 1000, clientY: 116 }))
  act(() => void fireEvent.mouseMove(document, { clientX: 980, clientY: 116 })) // past the 6px start distance
  act(() => void fireEvent.mouseMove(document, { clientX: 40, clientY: 300 }))
  const overlay = document.querySelector<HTMLElement>('.drag-chip')!.parentElement!
  // sensor delta (-960, 184) + grab offset (700, 16) + 12px gap
  expect(overlay.style.transform).toContain('translate3d(-248px, 212px')
  act(() => void fireEvent.mouseUp(document, { clientX: 40, clientY: 300 }))
})
