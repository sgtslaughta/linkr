import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DEFAULT_SETTINGS, emptyCollection, type Link } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { VIEWS } from '../../views/registry'
import { Shell } from '../Shell'
import { sortRows } from './tableSort'
import { TableView } from './TableView'
import { windowRange } from './windowRange'
import { useTableUi } from './tableState'
import { tipText } from '../tooltip/testkit'

const s = DEFAULT_SETTINGS
const mk = (n: number, title = (i: number) => `Link ${i}`): Link[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `l_${i}`,
    url: `https://site${i % 37}.example/p/${i}`,
    title: title(i),
    tags: [`t${i % 5}`],
    added: '2026-01-02T00:00:00Z',
    updated: '2026-02-03T00:00:00Z',
  }))
const bodyRows = () => within(screen.getByRole('grid').querySelector('tbody')!).queryAllByRole('row')

afterEach(() => vi.restoreAllMocks())
// the table state is global (settings.table): each test starts from none
beforeEach(() => {
  act(() => useLibrary.getState().load(emptyCollection()))
  useTableUi.setState({ open: false, draft: null })
})

test('windowRange: a slice around the viewport with overscan, all rows when small', () => {
  expect(windowRange(10000, 32, 3200, 640)).toEqual({ start: 92, end: 128, padTop: 2944, padBottom: (10000 - 128) * 32 })
  expect(windowRange(10, 32, 0, 640)).toEqual({ start: 0, end: 10, padTop: 0, padBottom: 0 })
})

test('table is an available view', () => {
  expect(VIEWS.find((v) => v.id === 'table')?.available).toBe(true)
})

test('150 links render every row; grid semantics', () => {
  render(<TableView links={mk(150)} settings={s} selectedId="l_3" onSelect={() => {}} />)
  const grid = screen.getByRole('grid')
  expect(grid).toHaveAttribute('aria-rowcount', '151')
  expect(grid).toHaveAttribute('aria-multiselectable', 'true')
  expect(grid).toHaveAttribute('tabindex', '0')
  expect(grid).toHaveAttribute('aria-activedescendant', 'row-l_3')
  expect(bodyRows()).toHaveLength(150)
  const sel = document.getElementById('row-l_3')!
  expect(sel).toHaveAttribute('aria-selected', 'true')
  expect(sel).toHaveAttribute('aria-rowindex', '5')
  // title links are no Tab stops either
  expect(grid.querySelectorAll('tbody [tabindex]:not([tabindex="-1"]):not(.grip), tbody a:not([tabindex="-1"])')).toHaveLength(0)
  expect(grid.querySelectorAll('tbody .grip[tabindex="0"]')).toHaveLength(1) // only the selected row's grip
  expect(grid.querySelector('tbody .grip[tabindex="0"]')!.closest('tr')).toBe(sel)
  expect(within(grid).getByRole('columnheader', { name: /Added/ })).toBeInTheDocument()
  expect(sel.textContent).toContain('2026-01-02')
})

test('tags: one chip, the rest folded into "+N" (named in full), never clipped mid-word (P1-031)', () => {
  const links = mk(2)
  links[0].tags = ['documentation', 'reference-material', 'javascript']
  render(<TableView links={links} settings={s} selectedId={null} onSelect={() => {}} />)
  const cells = screen.getByRole('grid').querySelectorAll('td.dt-tags')
  const more = within(cells[0] as HTMLElement).getByRole('button', { name: '2 more tags: reference-material, javascript' })
  expect(more).toHaveTextContent('+2')
  expect(tipText(more)).toBe('documentation, reference-material, javascript')
  expect(cells[0].querySelectorAll('.tags > :not(.dt-more)')).toHaveLength(1)
  expect(cells[1].querySelector('.dt-more')).toBeNull() // one tag: no fold
})

test('"+N" is a tab stop on the selected row only; activating it selects the row (the detail lists every tag)', async () => {
  const links = mk(2)
  links[0].tags = ['a', 'b', 'c']
  links[1].tags = ['d', 'e']
  const onSelect = vi.fn()
  render(<TableView links={links} settings={s} selectedId="l_0" onSelect={onSelect} />)
  const [on, off] = screen.getAllByRole('button', { name: /more tags?:/ })
  expect(on).toHaveAttribute('tabindex', '0')
  expect(off).toHaveAttribute('tabindex', '-1')
  const user = userEvent.setup()
  act(() => off.focus())
  await user.keyboard('{Enter}')
  expect(onSelect).toHaveBeenCalledWith('l_1')
})

test('10000 links render fewer than 100 rows, and the selected row is rendered', () => {
  render(<TableView links={mk(10000)} settings={s} selectedId="l_9000" onSelect={() => {}} />)
  expect(document.querySelectorAll('tbody tr').length).toBeLessThan(100)
  expect(document.getElementById('row-l_9000')).toHaveAttribute('aria-selected', 'true')
})

test('sorting 10k links is fast and stable', () => {
  const links = mk(10000, (i) => `Item ${i % 100}`)
  const t0 = performance.now()
  const out = sortRows(links, { key: 'title', dir: 'asc' }, s)
  if (process.env.PERF) expect(performance.now() - t0).toBeLessThan(300)
  // numeric collation: Item 2 before Item 10; equal titles keep their input order
  expect(out[0].title).toBe('Item 0')
  expect(out[100].title).toBe('Item 1')
  expect(out[200].title).toBe('Item 2')
  expect(out.slice(0, 3).map((l) => l.id)).toEqual(['l_0', 'l_100', 'l_200'])
})

test('header buttons sort asc, desc, then back to the given order', async () => {
  const links = mk(3, (i) => ['Bravo', 'Alpha', 'Charlie'][i])
  render(<TableView links={links} settings={s} selectedId={null} onSelect={() => {}} />)
  const user = userEvent.setup()
  const th = () => screen.getByRole('columnheader', { name: /Title/ })
  const titles = () => bodyRows().map((r) => r.querySelector('.dt-title')!.textContent)
  const btn = screen.getByRole('button', { name: /Title/ })
  expect(tipText(btn)).toEqual('Sort by Title')
  await user.click(btn)
  expect(titles()[0]).toBe('Alpha')
  expect(th()).toHaveAttribute('aria-sort', 'ascending')
  await user.click(btn)
  expect(titles()[0]).toBe('Charlie')
  expect(th()).toHaveAttribute('aria-sort', 'descending')
  await user.click(btn)
  expect(titles()).toEqual(['Bravo', 'Alpha', 'Charlie'])
  expect(th()).toHaveAttribute('aria-sort', 'none')
})

test('a row click only selects; the title link opens; a right click selects and asks for the menu', () => {
  const onSelect = vi.fn()
  const onMenu = vi.fn()
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  render(<TableView links={mk(3)} settings={s} selectedId={null} onSelect={onSelect} onMenu={onMenu} />)
  fireEvent.click(document.getElementById('row-l_1')!)
  expect(onSelect).toHaveBeenCalledWith('l_1')
  expect(open).not.toHaveBeenCalled()
  fireEvent.click(within(document.getElementById('row-l_1')!).getByRole('link', { name: 'Link 1' }))
  expect(open).toHaveBeenCalledWith('https://site1.example/p/1', '_blank', 'noopener,noreferrer')
  fireEvent.contextMenu(document.getElementById('row-l_2')!, { clientX: 5, clientY: 6 })
  expect(onSelect).toHaveBeenLastCalledWith('l_2')
  expect(onMenu).toHaveBeenCalledWith(expect.objectContaining({ id: 'l_2' }), 5, 6)
  expect(open).toHaveBeenCalledTimes(1)
})

test('a bucket lens adds its key as the first column and sorts by it', () => {
  const links = mk(4, (i) => ['d', 'c', 'b', 'a'][i]).map((l, i) => ({ ...l, tags: [['y'], ['x'], ['y'], ['x']][i] }))
  const buckets = [
    { key: 'x', label: 'x', links: [links[1], links[3]] },
    { key: 'y', label: 'y', links: [links[0], links[2]] },
  ]
  render(<TableView links={[links[1], links[3], links[0], links[2]]} settings={s} selectedId={null} onSelect={() => {}} lens="tag" buckets={buckets} />)
  const heads = screen.getAllByRole('columnheader')
  expect(heads[1]).toHaveTextContent('Tag') // after the select-all column
  fireEvent.click(screen.getByRole('button', { name: /Title/ }))
  // bucket order first, then the column sort inside each bucket
  expect(bodyRows().map((r) => r.querySelector('.dt-title')!.textContent)).toEqual(['a', 'c', 'b', 'd'])
})

function openShell() {
  const c = structuredClone(SAMPLE)
  c.settings.view = 'table'
  act(() => {
    useLibrary.getState().load(c, false)
    useLibrary.getState().select({ groupId: 'g_00000002', linkId: null })
  })
  render(<Shell />)
  return userEvent.setup()
}

test('in the Shell: j selects the next row, Enter opens it', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = openShell()
  const grid = screen.getByRole('grid')
  const rows = bodyRows()
  expect(rows.length).toBeGreaterThan(1)
  grid.focus()
  await user.keyboard('j')
  expect(grid).toHaveAttribute('aria-activedescendant', rows[0].id)
  await user.keyboard('j')
  expect(grid).toHaveAttribute('aria-activedescendant', rows[1].id)
  await user.keyboard('{ArrowUp}')
  expect(grid).toHaveAttribute('aria-activedescendant', rows[0].id)
  const id = rows[0].id.slice(4)
  const url = SAMPLE.groups.flatMap((g) => [g, ...g.groups]).flatMap((g) => g.links).find((l) => l.id === id)!.url
  await user.keyboard('{Enter}')
  expect(open).toHaveBeenCalledWith(url, '_blank', 'noopener,noreferrer')
})

test('in the Shell: j follows the column sort', async () => {
  const user = openShell()
  const grid = screen.getByRole('grid')
  await user.click(screen.getByRole('button', { name: /Title/ }))
  await user.click(screen.getByRole('button', { name: /Title/ })) // descending
  const rows = bodyRows()
  grid.focus()
  await user.keyboard('jj')
  expect(grid).toHaveAttribute('aria-activedescendant', rows[1].id)
})

// Round 1: scrolling, the active row outside the window, reveal after measuring, touch Open
const wrapOf = () => document.querySelector<HTMLElement>('.dt-wrap')!

test('two scroll events in one act do not crash (currentTarget read before the update)', () => {
  render(<TableView links={mk(10000)} settings={s} selectedId={null} onSelect={() => {}} />)
  const w = wrapOf()
  expect(() =>
    act(() => {
      w.scrollTop = 3200
      fireEvent.scroll(w)
      w.scrollTop = 6400
      fireEvent.scroll(w)
    }),
  ).not.toThrow()
  expect(screen.getByRole('grid')).toBeInTheDocument()
})

test('the active row stays rendered after scrolling far away', () => {
  render(<TableView links={mk(10000)} settings={s} selectedId="l_5" onSelect={() => {}} />)
  const w = wrapOf()
  act(() => {
    w.scrollTop = 300000
    fireEvent.scroll(w)
  })
  const ad = screen.getByRole('grid').getAttribute('aria-activedescendant')!
  expect(document.getElementById(ad)).toHaveAttribute('aria-selected', 'true')
  expect(document.querySelectorAll('tbody tr').length).toBeLessThan(100)
})

test('the selected row is revealed once the viewport height is known', () => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('dt-wrap') ? 320 : 0
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'THEAD' ? 32 : 0
  })
  render(<TableView links={mk(10000)} settings={s} selectedId="l_5000" onSelect={() => {}} />)
  const top = wrapOf().scrollTop
  const rowTop = 32 + 5000 * 32 // under the 32px sticky header
  expect(top + 32).toBeLessThanOrEqual(rowTop)
  expect(rowTop + 32).toBeLessThanOrEqual(top + 320)
})

test('each row has a launch button: no tab stop, keeps grid focus, opens without selecting', () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const onSelect = vi.fn()
  render(<TableView links={mk(3)} settings={s} selectedId="l_1" onSelect={onSelect} />)
  const btns = within(screen.getByRole('grid').querySelector('tbody')!).getAllByRole('button').filter((b) => !b.classList.contains('grip'))
  expect(btns).toHaveLength(3)
  expect(btns[1]).toHaveAccessibleName('Open Link 1')
  expect(btns[1]).toHaveAttribute('tabindex', '-1')
  expect(fireEvent.mouseDown(btns[1])).toBe(false) // T17: default prevented, focus stays on the grid
  fireEvent.click(btns[1])
  expect(open).toHaveBeenCalledWith('https://site1.example/p/1', '_blank', 'noopener,noreferrer')
  expect(onSelect).not.toHaveBeenCalled()
})

test('Home and End in the grid select the first and last rows', async () => {
  const user = openShell()
  const grid = screen.getByRole('grid')
  const rows = bodyRows()
  grid.focus()
  await user.keyboard('{End}')
  expect(grid).toHaveAttribute('aria-activedescendant', rows[rows.length - 1].id)
  await user.keyboard('{Home}')
  expect(grid).toHaveAttribute('aria-activedescendant', rows[0].id)
})
