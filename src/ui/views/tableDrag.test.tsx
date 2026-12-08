import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { findGroup, findLink } from '../../model/tree'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { collide, DndShell, isDragging, onDragEnd } from '../Dnd'
import { Toaster, useToasts } from '../kit/toast'
import { selection, useSelection } from '../selection/store'
import { setTable } from './tableState'
import { TableView } from './TableView'
import { tipText } from '../tooltip/testkit'

const l = (n: number) => `l_${n.toString(36).padStart(8, '0')}`
const g = (n: number) => `g_${n.toString(36).padStart(8, '0')}`
const lib = () => useLibrary.getState()
const dev = () => findGroup(lib().collection, g(2))!
const groupOf = (id: string) => findLink(lib().collection, id)?.group.name

const table = (canDrag = true) => (
  <DndShell>
    <Toaster />
    <TableView links={dev().links} settings={lib().collection.settings} selectedId={null} onSelect={() => {}} canDrag={canDrag} />
  </DndShell>
)

beforeEach(() => {
  act(() => {
    lib().load(structuredClone(SAMPLE))
    selection.clear()
    setTable((t) => ({ ...t, sort: undefined, filters: undefined }))
  })
})

test('a row has a drag grip; dropping it on a group moves the link', () => {
  render(table())
  expect(screen.getByRole('button', { name: 'Drag GitHub' })).toBeInTheDocument()
  act(() => onDragEnd({ active: { id: l(1) }, over: { id: `group:${g(6)}` } }))
  expect(groupOf(l(1))).toBe('Games')
})

test('unsorted: dropping a row on another row reorders', () => {
  render(table())
  expect(tipText(screen.getByRole('button', { name: 'Drag GitHub' }))).toEqual(expect.stringContaining('reorder'))
  act(() => onDragEnd({ active: { id: l(1) }, over: { id: l(3) } }))
  expect(dev().links.slice(0, 3).map((x) => x.id)).toEqual([l(2), l(3), l(1)])
})

test('sorted: the grip says to clear the sort, and a drag to a group still works', () => {
  act(() => setTable((t) => ({ ...t, sort: { key: 'title', dir: 'asc' } })))
  render(table())
  expect(tipText(screen.getByRole('button', { name: 'Drag GitHub' }))).toEqual(expect.stringContaining('Clear sort to reorder'))
  act(() => onDragEnd({ active: { id: l(1) }, over: { id: `group:${g(7)}` } }))
  expect(groupOf(l(1))).toBe('Reading')
})

test('keyboard: Space on the grip picks the row up, Escape drops it', async () => {
  const user = userEvent.setup()
  render(table())
  screen.getByRole('button', { name: 'Drag GitHub' }).focus()
  await user.keyboard(' ')
  expect(isDragging()).toBe(true)
  await user.keyboard('{Escape}')
  expect(isDragging()).toBe(false)
  expect(groupOf(l(1))).toBe('Dev')
})

test('read-only: the grip explains instead of doing nothing', async () => {
  act(() => lib().load(structuredClone(SAMPLE), true))
  render(table())
  screen.getByRole('button', { name: 'Drag GitHub' }).focus()
  await userEvent.keyboard(' ') // the keyboard path alone
  expect((await screen.findAllByText(/can't be changed|read-only/i)).length).toBeGreaterThan(0)
})

test('dragging a selected item moves the whole selection as one undo; an unselected one moves alone', () => {
  act(() => useSelection.setState({ ids: new Set([l(1), l(2), l(4)]), anchor: l(1) }))
  const before = lib().rev
  act(() => onDragEnd({ active: { id: l(2) }, over: { id: `group:${g(6)}` } }))
  expect([l(1), l(2), l(4)].map(groupOf)).toEqual(['Games', 'Games', 'Games'])
  expect(lib().rev).toBe(before + 1)
  act(() => lib().undo())
  expect([l(1), l(2), l(4)].map(groupOf)).toEqual(['Dev', 'Dev', 'Dev'])
  act(() => onDragEnd({ active: { id: l(5) }, over: { id: `group:${g(6)}` } }))
  expect([l(5), l(6)].map(groupOf)).toEqual(['Games', 'Dev'])
  act(() => useSelection.setState({ ids: new Set([l(6), l(7)]), anchor: null })) // l(8) is not part of it
  act(() => onDragEnd({ active: { id: l(8) }, over: { id: `group:${g(7)}` } }))
  expect([l(6), l(7), l(8)].map(groupOf)).toEqual(['Dev', 'Dev', 'Reading'])
})

test('keyboard: arrows walk the rows and Space drops the row there', async () => {
  // jsdom has no layout: stack the rows 32px apart so dnd-kit can measure them
  const rect = (top: number, left = 0, width = 600, height = 32) => ({ top, left, width, height, bottom: top + height, right: left + width, x: left, y: top, toJSON: () => ({}) }) as DOMRect
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const rows = [...document.querySelectorAll('tbody tr[role=row]')]
    const i = rows.indexOf(this)
    return i >= 0 ? rect(i * 32) : rect(-1000, -1000, 1, 1)
  })
  const user = userEvent.setup()
  render(table())
  screen.getByRole('button', { name: 'Drag MDN Web Docs' }).focus()
  await user.keyboard(' ')
  await user.keyboard('{ArrowUp}')
  await user.keyboard('{ArrowUp}')
  await user.keyboard(' ')
  expect(groupOf(l(4))).toBe('Dev') // never jumped to a group
  expect(dev().links.map((x) => x.id).indexOf(l(4))).toBeLessThan(3) // moved up among the rows
  vi.restoreAllMocks()
})

const box = (top: number, left: number, w: number, h: number) => ({ top, left, width: w, height: h, bottom: top + h, right: left + w })
const targets = () => {
  const rects = new Map([
    ['a', box(0, 300, 400, 30)],
    ['b', box(40, 300, 400, 30)],
    ['group:g', box(0, 0, 200, 30)],
  ])
  const droppableContainers = [...rects.keys()].map((id) => ({ id, disabled: false, node: { current: null }, rect: { current: rects.get(id)! }, data: { current: undefined } }))
  return { rects, droppableContainers }
}
const hit = (x: number, y: number) => {
  const { rects, droppableContainers } = targets()
  const active = { id: 'a', data: { current: undefined }, rect: { current: { initial: null, translated: null } } }
  return collide({ active, collisionRect: box(0, 300, 400, 30), droppableRects: rects, droppableContainers, pointerCoordinates: { x, y } } as unknown as Parameters<typeof collide>[0]).map((c) => c.id)
}

test('a pointer drop over a target hits it, in a gap hits the nearest row, outside the list hits nothing', () => {
  expect(hit(500, 50)).toEqual(['b'])
  expect(hit(500, 35).length).toBeGreaterThan(0) // the gap between rows snaps to a row
  expect(hit(500, 35)).not.toContain('group:g')
  expect(hit(100, 400)).toEqual([]) // nav whitespace below the groups
  expect(hit(5000, 5000)).toEqual([]) // off the page
})

test('a selection dropped on a link in its own group reorders as a block; on its own group it says so', () => {
  render(<Toaster />)
  act(() => useSelection.setState({ ids: new Set([l(1), l(2), l(4)]), anchor: l(1) }))
  const before = lib().rev
  act(() => onDragEnd({ active: { id: l(2) }, over: { id: l(6) } }))
  expect(dev().links.slice(0, 6).map((x) => x.id)).toEqual([l(3), l(5), l(6), l(1), l(2), l(4)])
  expect(lib().rev).toBe(before + 1)
  expect(screen.getAllByText('Moved 3 links').length).toBeGreaterThan(0)
  act(() => lib().undo())
  expect(dev().links.slice(0, 4).map((x) => x.id)).toEqual([l(1), l(2), l(3), l(4)])
  const rev = lib().rev
  act(() => onDragEnd({ active: { id: l(2) }, over: { id: `group:${g(2)}` } }))
  expect(lib().rev).toBe(rev)
  expect(useToasts.getState().items.map((t) => t.message)).toContain('Already in Dev')
  act(() => useSelection.setState({ ids: new Set(), anchor: null }))
  act(() => onDragEnd({ active: { id: l(5) }, over: { id: `group:${g(2)}` } }))
  expect(lib().rev).toBe(rev)
})
