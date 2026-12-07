import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { emptyCollection, type Link } from '../../model/types'
import { useLibrary } from '../../store/library'
import { TableView } from './TableView'
import { FilterToggle } from './TableHead'
import { IDLE_MS, useTableUi } from './tableState'

const mk = (n: number): Link[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `l_${i}`,
    url: `https://site${i}.example/p/${i}`,
    title: ['Bravo', 'Alpha', 'Charlie', 'Delta'][i % 4] + i,
    short: `s${i}`,
    tags: [['dev/rust'], ['dev'], ['devops'], ['fun']][i % 4],
    added: '2026-01-02T00:00:00Z',
    updated: '2026-02-03T00:00:00Z',
  }))
const lib = () => useLibrary.getState()
const table = () => lib().collection.settings.table
const sep = (name: RegExp) => screen.getByRole('separator', { name })
const titles = () => [...document.querySelectorAll('tbody .dt-title')].map((e) => e.textContent)

function setup(readOnly = false, n = 4) {
  act(() => lib().load(emptyCollection(), readOnly))
  const onSelect = vi.fn()
  render(
    <>
      <FilterToggle />
      <TableView links={mk(n)} settings={lib().collection.settings} selectedId={null} onSelect={onSelect} />
    </>,
  )
  return onSelect
}

beforeEach(() => useTableUi.setState({ open: false, draft: null }))
afterEach(() => vi.useRealTimers())

test('each sized column has a focusable separator; the title has none (it takes the rest)', () => {
  setup()
  const s = sep(/Resize Domain/)
  expect(s).toHaveAttribute('aria-orientation', 'vertical')
  expect(s).toHaveAttribute('tabindex', '0')
  expect(s).toHaveAttribute('aria-valuenow', '140')
  expect(screen.queryByRole('separator', { name: /Resize Title/ })).toBeNull()
})

test('keyboard resize: 8px, Shift 32px, written once after the keys go idle', () => {
  vi.useFakeTimers()
  setup()
  const s = sep(/Resize Domain/)
  fireEvent.keyDown(s, { key: 'ArrowRight' })
  fireEvent.keyDown(s, { key: 'ArrowRight', shiftKey: true })
  fireEvent.keyDown(s, { key: 'ArrowLeft' })
  expect(s).toHaveAttribute('aria-valuenow', '172')
  expect(table()).toBeUndefined()
  act(() => vi.advanceTimersByTime(IDLE_MS))
  expect(table()).toEqual({ widths: { domain: 172 } })
  act(() => lib().undo())
  expect(table()).toBeUndefined()
})

test('a pointer drag is one undo step and never selects a row', () => {
  const onSelect = setup()
  const s = sep(/Resize Type/)
  fireEvent.pointerDown(s, { clientX: 100, pointerId: 1, button: 0 })
  for (const x of [110, 130, 160]) fireEvent.pointerMove(s, { clientX: x, pointerId: 1 })
  expect(table()).toBeUndefined()
  fireEvent.pointerUp(s, { clientX: 160, pointerId: 1 })
  fireEvent.click(s)
  expect(table()).toEqual({ widths: { type: 148 } })
  expect(onSelect).not.toHaveBeenCalled()
  act(() => lib().undo())
  expect(table()).toBeUndefined()
  expect(lib().canUndo).toBe(false)
})

test('widths clamp to the column minimum', () => {
  setup()
  const s = sep(/Resize Shortname/)
  fireEvent.keyDown(s, { key: 'ArrowLeft', shiftKey: true })
  fireEvent.keyDown(s, { key: 'ArrowLeft', shiftKey: true })
  expect(s).toHaveAttribute('aria-valuenow', '48')
})

test('read-only: the change applies for the session and nothing is written', () => {
  setup(true)
  const s = sep(/Resize Domain/)
  fireEvent.pointerDown(s, { clientX: 0, pointerId: 1, button: 0 })
  fireEvent.pointerMove(s, { clientX: 40, pointerId: 1 })
  fireEvent.pointerUp(s, { clientX: 40, pointerId: 1 })
  expect(s).toHaveAttribute('aria-valuenow', '180')
  expect(table()).toBeUndefined()
  expect(lib().canUndo).toBe(false)
})

test('sort cycles asc, desc, none with aria-sort, and is saved', async () => {
  setup()
  const user = userEvent.setup()
  const th = () => screen.getByRole('columnheader', { name: /Title/ })
  await user.click(screen.getByRole('button', { name: 'Title' }))
  expect(th()).toHaveAttribute('aria-sort', 'ascending')
  expect(table()).toEqual({ sort: { key: 'title', dir: 'asc' } })
  await user.click(screen.getByRole('button', { name: 'Title' }))
  expect(th()).toHaveAttribute('aria-sort', 'descending')
  expect(titles()[0]).toBe('Delta3')
  await user.click(screen.getByRole('button', { name: 'Title' }))
  expect(th()).toHaveAttribute('aria-sort', 'none')
  expect(table()).toBeUndefined()
})

test('filters: hidden until the funnel, counted, AND-ed, with an empty state that clears them', () => {
  vi.useFakeTimers()
  setup()
  const box = () => screen.getByRole('searchbox', { name: 'Filter Title' })
  expect(screen.queryByRole('searchbox', { name: 'Filter Title' })).toBeNull()
  const funnel = screen.getByRole('button', { name: /^Filters/ })
  expect(funnel).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(funnel)
  expect(funnel).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('grid')).toHaveAttribute('aria-rowcount', '6')
  fireEvent.change(screen.getByRole('combobox', { name: 'Filter Tags' }), { target: { value: 'dev' } })
  expect(titles()).toEqual(['Bravo0', 'Alpha1'])
  expect(table()).toEqual({ filters: { tags: 'dev' } })
  fireEvent.change(box(), { target: { value: 'al' } })
  fireEvent.change(box(), { target: { value: 'alp' } })
  expect(titles()).toEqual(['Alpha1'])
  expect(table()).toEqual({ filters: { tags: 'dev' } })
  act(() => vi.advanceTimersByTime(IDLE_MS))
  expect(table()).toEqual({ filters: { tags: 'dev', title: 'alp' } })
  expect(funnel).toHaveAccessibleName('Filters (2 active)')
  fireEvent.change(box(), { target: { value: 'zzz' } })
  const empty = screen.getByText('No links match these filters').closest('.empty-state') as HTMLElement
  fireEvent.click(within(empty).getByRole('button', { name: 'Clear filters' }))
  expect(titles()).toHaveLength(4)
  expect(table()).toBeUndefined()
  expect(funnel).toHaveAccessibleName('Filters')
})

test('a filtered 10k table still windows', () => {
  setup(false, 10000)
  act(() => useTableUi.setState({ draft: { filters: { tags: 'dev' } } }))
  expect(screen.getByRole('grid')).toHaveAttribute('aria-rowcount', String(5000 + 1))
  expect(document.querySelectorAll('tbody tr').length).toBeLessThan(100)
  // spacers have a cell per column: a folded column never leaves a phantom one
  document.querySelectorAll('tr.dt-pad').forEach((tr) => expect(tr.children).toHaveLength(8)) // 7 + the checkbox column
})
