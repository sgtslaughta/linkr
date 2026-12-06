import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { emptyCollection, type Link } from '../../model/types'
import { useLibrary } from '../../store/library'
import { TableView } from './TableView'
import { IDLE_MS, useTableUi } from './tableState'

const mk = (n: number): Link[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `l_${i}`,
    url: `https://site${i}.example/p/${i}`,
    title: ['Bravo', 'Alpha', 'Charlie', 'Delta'][i % 4] + i,
    tags: [['dev/rust'], ['dev'], ['devops'], ['fun']][i % 4],
    added: '2026-01-02T00:00:00Z',
    updated: '2026-02-03T00:00:00Z',
  }))
const lib = () => useLibrary.getState()
const table = () => lib().collection.settings.table
const sep = (name: RegExp) => screen.getByRole('separator', { name })

function setup(readOnly = false, n = 4) {
  act(() => lib().load(emptyCollection(), readOnly))
  const onSelect = vi.fn()
  render(<TableView links={mk(n)} settings={lib().collection.settings} selectedId={null} onSelect={onSelect} />)
  return onSelect
}

beforeEach(() => useTableUi.setState({ draft: null, session: null }))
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
  const s = sep(/Resize Short/)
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
