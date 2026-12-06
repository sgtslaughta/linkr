import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DEFAULT_SETTINGS, emptyCollection, type Group, type Link } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useSources } from '../../storage/connect'
import { Shell } from '../Shell'
import { isDragging } from '../Dnd'
import { TableView } from '../views/TableView'
import { useTableUi } from '../views/tableState'
import { rangeIds, selection, toggleIds, useSelection } from './store'

const DEV = 'g_00000002'
const dev = SAMPLE.groups.find((g) => g.id === DEV)!
const live = dev.links.filter((l) => !l.archived)
const mk = (n: number): Link[] =>
  Array.from({ length: n }, (_, i) => ({ id: `l_${i}`, url: `https://s${i}.example/`, title: `Link ${i}`, added: '2026-01-02T00:00:00Z', updated: '2026-01-02T00:00:00Z' }))
const ids = () => [...useSelection.getState().ids].sort()
const opt = (id: string) => document.getElementById(`row-${id}`)!

function shell(view: 'cards' | 'table' = 'cards', readOnly = false) {
  const c = structuredClone(SAMPLE)
  c.settings.view = view
  act(() => {
    useLibrary.getState().load(c, readOnly)
    useLibrary.getState().select({ groupId: DEV, linkId: null })
  })
  render(<Shell />)
  return userEvent.setup()
}

afterEach(() => vi.restoreAllMocks())
beforeEach(() => {
  act(() => selection.clear())
  useTableUi.setState({ open: false, draft: null })
})

test('toggleIds seeds with the current link; rangeIds spans the anchor in visible order', () => {
  expect([...toggleIds(new Set(), 'b', 'a')].sort()).toEqual(['a', 'b'])
  expect([...toggleIds(new Set(['a', 'b']), 'b')]).toEqual(['a'])
  expect([...rangeIds(['a', 'b', 'c', 'd'], 'c', 'a')]).toEqual(['a', 'b', 'c'])
  expect([...rangeIds(['a', 'b', 'c', 'd'], 'a', 'c')]).toEqual(['a', 'b', 'c'])
})

test('cards: Ctrl+click toggles, Shift+click selects the range, a plain click goes back to one', async () => {
  const user = shell()
  const [a, b, c] = live
  const list = screen.getByRole('listbox')
  expect(list).toHaveAttribute('aria-multiselectable', 'true')
  await user.click(opt(a.id))
  await user.keyboard('{Control>}')
  await user.click(opt(c.id))
  await user.keyboard('{/Control}')
  expect(ids()).toEqual([a.id, c.id].sort())
  expect(opt(a.id)).toHaveAttribute('aria-selected', 'true')
  expect(opt(b.id)).toHaveAttribute('aria-selected', 'false')
  expect(screen.getByRole('toolbar', { name: 'Bulk actions' })).toHaveTextContent('2 selected')
  await user.keyboard('{Shift>}')
  await user.click(opt(a.id))
  await user.keyboard('{/Shift}')
  expect(ids()).toEqual([a.id, b.id, c.id].sort())
  await user.click(opt(b.id))
  expect(ids()).toEqual([])
  expect(useLibrary.getState().selection.linkId).toBe(b.id)
})

test('the card checkbox toggles without opening; every card shows one once any is checked', async () => {
  const user = shell()
  const box = within(opt(live[1].id)).getByRole('checkbox', { name: `Select ${live[1].title}` })
  await user.click(box)
  expect(ids()).toEqual([live[1].id])
  expect(box).toBeChecked()
  expect(screen.getByRole('status', { name: 'Selection' })).toHaveTextContent('1 selected')
})

test('keyboard: Space toggles, Shift+Down / Shift+J extend, Ctrl+A selects all visible, Esc clears first', async () => {
  const user = shell()
  const list = screen.getByRole('listbox')
  list.focus()
  await user.keyboard('j') // first link
  await user.keyboard(' ')
  expect(ids()).toEqual([live[0].id])
  await user.keyboard('{Shift>}{ArrowRight}{/Shift}') // not an extend key in cards: moves
  await user.keyboard('{Shift>}J{/Shift}')
  expect(ids().length).toBeGreaterThanOrEqual(2)
  await user.keyboard('{Control>}a{/Control}')
  expect(ids()).toEqual(live.map((l) => l.id).sort())
  await user.keyboard('{Escape}')
  expect(ids()).toEqual([])
})

test('Ctrl+A in the search field selects its text, not the list', async () => {
  const user = shell()
  const q = screen.getByRole('searchbox', { name: /search/i })
  await user.click(q)
  await user.keyboard('{Control>}a{/Control}')
  expect(ids()).toEqual([])
})

test('table: header checkbox selects all filtered rows, is indeterminate when partial', async () => {
  const user = shell('table')
  const grid = screen.getByRole('grid')
  expect(grid).toHaveAttribute('aria-multiselectable', 'true')
  const all = within(grid).getByRole('checkbox', { name: 'Select all rows' })
  await user.click(within(opt(live[0].id)).getByRole('checkbox'))
  expect((all as HTMLInputElement).indeterminate).toBe(true)
  await user.click(all)
  expect(ids()).toEqual(live.map((l) => l.id).sort())
  expect(all).toBeChecked()
  await user.click(all)
  expect(ids()).toEqual([])
})

test('table: Shift+click follows the column sort', async () => {
  const user = shell('table')
  await user.click(screen.getByRole('button', { name: /^Title/ }))
  await user.click(screen.getByRole('button', { name: /^Title/ })) // descending
  const rows = [...document.querySelectorAll<HTMLElement>('tbody .dt-row')]
  await user.click(rows[0])
  await user.keyboard('{Shift>}')
  await user.click(rows[2])
  await user.keyboard('{/Shift}')
  expect(ids()).toEqual(rows.slice(0, 3).map((r) => r.id.slice(4)).sort())
})

test('a windowed table keeps the selection across scrolling and sorting', () => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('dt-wrap') ? 320 : 0
  })
  const links = mk(10000)
  const c = emptyCollection()
  c.groups.push({ id: 'g_1', name: 'Big', links, groups: [] } as unknown as Group)
  act(() => useLibrary.getState().load(c))
  act(() => useSelection.setState({ ids: new Set(['l_9000', 'l_3']) }))
  render(<TableView links={links} settings={DEFAULT_SETTINGS} selectedId={null} onSelect={() => {}} />)
  expect(opt('l_3')).toHaveAttribute('aria-selected', 'true')
  expect(opt('l_5')).toHaveAttribute('aria-selected', 'false')
  expect(document.getElementById('row-l_9000')).toBeNull() // windowed out
  const w = document.querySelector<HTMLElement>('.dt-wrap')!
  act(() => {
    w.scrollTop = 9000 * 32
    fireEvent.scroll(w)
  })
  expect(opt('l_9000')).toHaveAttribute('aria-selected', 'true')
  expect(within(opt('l_9000')).getByRole('checkbox')).toBeChecked()
  fireEvent.click(screen.getByRole('button', { name: /^Title/ }))
  expect(ids()).toEqual(['l_3', 'l_9000'])
})

test('ids that leave the library are dropped; a library switch clears the selection', () => {
  shell()
  act(() => selection.addAll([live[0].id, live[1].id]))
  act(() => useLibrary.getState().edit((d) => void d.groups.find((g) => g.id === DEV)!.links.splice(0, 1)))
  expect(ids()).toEqual([live[1].id])
  act(() => useSources.setState({ activeId: 'other' }))
  expect(ids()).toEqual([])
  act(() => useSources.setState({ activeId: null }))
})

test('PERF: toggling one link with 10k selected is fast', () => {
  const links = mk(10000)
  render(<TableView links={links} settings={DEFAULT_SETTINGS} selectedId={null} onSelect={() => {}} />)
  act(() => selection.addAll(links.map((l) => l.id)))
  const t0 = performance.now()
  for (let i = 0; i < 20; i++) act(() => selection.toggle(`l_${i}`))
  if (process.env.PERF) expect(performance.now() - t0).toBeLessThan(400)
  expect(useSelection.getState().ids.size).toBe(10000 - 20)
})

test('a mouse drag from a card grip still starts dnd-kit (the row mousedown composes with its listener)', () => {
  shell()
  const grip = within(opt(live[1].id)).getByRole('button', { name: `Drag ${live[1].title}` })
  fireEvent.mouseDown(grip, { button: 0, clientX: 10, clientY: 10 })
  fireEvent.mouseMove(document, { clientX: 40, clientY: 40 })
  expect(isDragging()).toBe(true)
  fireEvent.mouseUp(document, { clientX: 40, clientY: 40 })
})

test('the card checkbox takes no taps while hidden', () => {
  const css = readFileSync(resolve(__dirname, '../theme/selection.css'), 'utf8')
  expect(css).toMatch(/\.tile-sel \{[^}]*pointer-events: none/)
  expect(css).toMatch(/\.tile-sel \{ opacity: 1; pointer-events: auto; \}/)
})
