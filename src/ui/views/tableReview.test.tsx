import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { emptyCollection, type Link } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useSources } from '../../storage/connect'
import { Shell } from '../Shell'
import { TableView } from './TableView'
import { useViewPrefs } from '../../views/viewPrefs'
import { IDLE_MS, setTable, useTableUi } from './tableState'

const lib = () => useLibrary.getState()
const T = '2026-01-01T00:00:00Z'
const mk = (n: number): Link[] =>
  Array.from({ length: n }, (_, i) => ({ id: `l_${i}`, url: `https://s${i % 2}.example/${i}`, title: `L${i}`, added: T, updated: T }))

beforeEach(() => {
  act(() => lib().load(emptyCollection()))
  localStorage.clear()
  useViewPrefs.setState({ cache: {} })
  useTableUi.setState({ open: false, draft: null })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('with column filters on, the header count and Open all use only the rows the table shows', () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const c = structuredClone(SAMPLE)
  c.settings.view = 'table'
  c.settings.openTabsConfirmAbove = 1000
  act(() => {
    lib().load(c)
    lib().select({ groupId: c.groups[1].id, linkId: null })
  })
  render(<Shell />)
  const before = screen.getByRole('button', { name: /^Open all \d+$/ }).textContent
  const rows = () => [...document.querySelectorAll('tbody tr.dt-row')]
  const all = rows().length
  const host = document.querySelector('tbody td.dt-domain')!.textContent!
  act(() => setTable((t) => ({ ...t, filters: { domain: host } })))
  const shown = rows().length
  expect(shown).toBeGreaterThan(0)
  expect(shown).toBeLessThan(all)
  const btn = screen.getByRole('button', { name: new RegExp(`^Open all ${shown}$`) })
  expect(btn.textContent).not.toBe(before)
  expect(document.querySelector('.ft')!.textContent).toContain(`${shown} of ${all} links match the column filters`)
  expect(screen.getAllByRole('status').some((e) => new RegExp(`^${shown} links?`).test(e.textContent ?? ''))).toBe(true)
  fireEvent.click(btn)
  expect(open).toHaveBeenCalledTimes(shown)
  for (const [url] of open.mock.calls) expect(String(url)).toContain(host)
})

test('a pending resize is dropped when the library changes within the idle window', () => {
  vi.useFakeTimers()
  render(<TableView links={mk(3)} settings={lib().collection.settings} selectedId={null} onSelect={() => {}} />)
  fireEvent.keyDown(screen.getByRole('separator', { name: /Resize Domain/ }), { key: 'ArrowRight' })
  const other = emptyCollection()
  act(() => lib().load(other))
  act(() => vi.advanceTimersByTime(IDLE_MS * 2))
  expect(lib().collection.settings.table).toBeUndefined()
  expect(lib().canUndo).toBe(false)
})

test('undo inside the idle window drops the pending change instead of writing it over the undo', () => {
  vi.useFakeTimers()
  render(<TableView links={mk(3)} settings={lib().collection.settings} selectedId={null} onSelect={() => {}} />)
  act(() => setTable((t) => ({ ...t, widths: { domain: 200 } })))
  fireEvent.keyDown(screen.getByRole('separator', { name: /Resize Type/ }), { key: 'ArrowRight' })
  act(() => lib().undo())
  act(() => vi.advanceTimersByTime(IDLE_MS * 2))
  expect(lib().collection.settings.table).toBeUndefined()
  expect(lib().canRedo).toBe(true)
})

test('a read-only table state is kept on this device, per library', () => {
  act(() => lib().load(emptyCollection(), true))
  act(() => setTable(() => ({ widths: { domain: 300 } })))
  expect(JSON.parse(localStorage.getItem('linkr:view-prefs:sample')!).table).toEqual({ widths: { domain: 300 } })
  expect(lib().canUndo).toBe(false)
  act(() => useSources.setState({ activeId: 's_other' }))
  expect(localStorage.getItem('linkr:view-prefs:s_other')).toBeNull()
  act(() => useSources.setState({ activeId: null }))
})

test('a lens that replaces a filtered column keeps that filter visible in its own column', () => {
  const links = mk(4)
  const buckets = [
    { key: 's0.example', label: 's0.example', links: [links[0], links[2]] },
    { key: 's1.example', label: 's1.example', links: [links[1], links[3]] },
  ]
  act(() => setTable(() => ({ filters: { domain: 's1' } })))
  useTableUi.setState({ open: true })
  render(<TableView links={links} settings={lib().collection.settings} selectedId={null} onSelect={() => {}} lens="domain" buckets={buckets} />)
  const box = screen.getByRole('searchbox', { name: 'Filter Domain' })
  expect(box).toHaveValue('s1')
  expect(box.closest('td')).toHaveClass('dt-c-lens')
  fireEvent.change(box, { target: { value: '' } })
  expect(document.querySelectorAll('tbody tr.dt-row')).toHaveLength(4)
})

test('filter cells are cells, not column headers, and keep their labels', () => {
  useTableUi.setState({ open: true })
  render(<TableView links={mk(2)} settings={lib().collection.settings} selectedId={null} onSelect={() => {}} />)
  const box = screen.getByRole('searchbox', { name: 'Filter Title' })
  expect(box.closest('td')).not.toBeNull()
  expect(document.querySelectorAll('.dt-filters th')).toHaveLength(0)
  expect(screen.getAllByRole('columnheader')).toHaveLength(7) // 6 + select all: no shortnames, no Shortname column
})

test('P2-050: the Shortname column shows only when a link has one; it is labelled "Shortname" (P2-024)', () => {
  const { unmount } = render(<TableView links={mk(2)} settings={lib().collection.settings} selectedId={null} onSelect={() => {}} />)
  expect(screen.queryByRole('columnheader', { name: /Shortname/ })).toBeNull()
  unmount()
  render(<TableView links={[...mk(2), { ...mk(3)[2], short: 'gh' }]} settings={lib().collection.settings} selectedId={null} onSelect={() => {}} />)
  expect(screen.getByRole('columnheader', { name: /^Shortname/ })).toBeInTheDocument()
  expect(screen.getAllByRole('columnheader')).toHaveLength(8)
})

test('read-only, after a reload: a sort and filter kept on this device render without a re-render loop', () => {
  act(() => lib().load(emptyCollection(), true))
  localStorage.setItem('linkr:view-prefs:sample', JSON.stringify({ table: { sort: { key: 'title', dir: 'desc' }, filters: { domain: 's0' } } }))
  render(<TableView links={mk(4)} settings={lib().collection.settings} selectedId="l_2" onSelect={() => {}} />)
  expect([...document.querySelectorAll('tbody td.dt-name')].map((td) => td.textContent)).toEqual(['L2', 'L0'])
})
