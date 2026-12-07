import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test } from 'vitest'
import { findGroup, findLink } from '../../model/tree'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { DndShell, isDragging, onDragEnd } from '../Dnd'
import { Toaster } from '../kit/toast'
import { selection, useSelection } from '../selection/store'
import { setTable } from './tableState'
import { TableView } from './TableView'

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
  expect(screen.getByRole('button', { name: 'Drag GitHub' })).toHaveAttribute('title', expect.stringContaining('reorder'))
  act(() => onDragEnd({ active: { id: l(1) }, over: { id: l(3) } }))
  expect(dev().links.slice(0, 3).map((x) => x.id)).toEqual([l(2), l(3), l(1)])
})

test('sorted: the grip says to clear the sort, and a drag to a group still works', () => {
  act(() => setTable((t) => ({ ...t, sort: { key: 'title', dir: 'asc' } })))
  render(table())
  expect(screen.getByRole('button', { name: 'Drag GitHub' })).toHaveAttribute('title', expect.stringContaining('Clear sort to reorder'))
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
  await userEvent.click(screen.getByRole('button', { name: 'Drag GitHub' }))
  await userEvent.keyboard(' ')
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
