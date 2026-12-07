// P2-036 (Q5): a card spanning 2 or 3 tracks (--card-span) puts fewer cards in a row; the window counts rows of cards.
import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Link } from '../../model/types'
import { useLibrary } from '../../store/library'
import { DndShell } from '../Dnd'
import { LinkTiles } from './LinkTiles'
import { perRow } from './tileWindow'

const T = '2026-01-01T00:00:00.000Z'
const mk = (n: number): Link[] => Array.from({ length: n }, (_, i) => ({ id: `l_${i}`, url: `https://s${i % 9}.example/${i}`, title: `Link ${i}`, added: T, updated: T }))
const options = () => [...document.querySelectorAll<HTMLElement>('.tiles:not(.tiles-probe) > .tile')]
const index = (el: HTMLElement) => Number(el.getAttribute('aria-rowindex')) - 1

test('cards per row: tracks over the card span', () => {
  expect(perRow('100px 100px 100px 100px 100px 100px', '')).toBe(6)
  expect(perRow('100px 100px 100px 100px 100px 100px', 'span 2')).toBe(3)
  expect(perRow('100px 100px 100px 100px 100px 100px', 'span 3')).toBe(2)
  expect(perRow('336px 336px', 'span 3')).toBe(1)
  expect(perRow('none', 'auto')).toBe(1)
})

/** jsdom lays nothing out: the grid has 6 tracks and every card the span in `grid`; rows are fixed (Comfortable,
 * Compact: grid-auto-rows in px) or the 120px guess (Spacious). Change `grid.span` and `resize()` to change it live. */
const grid = { span: 1, rows: '' }
function spanGrid(span: number, rows: string) {
  Object.assign(grid, { span, rows })
  const orig = window.getComputedStyle
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, p) => {
    const cs = orig(el, p)
    return new Proxy(cs, {
      get(t, k) {
        if (k === 'gridTemplateColumns' && el.classList.contains('tiles')) return '1fr 1fr 1fr 1fr 1fr 1fr'
        if (k === 'gridAutoRows' && el.classList.contains('tiles')) return grid.rows
        if (k === 'gridColumnStart' && el.classList.contains('tile')) return `span ${grid.span}`
        if (k === 'getPropertyValue' && el.classList.contains('tiles')) return (n: string) => (n === '--card-span' ? String(grid.span) : t.getPropertyValue(n))
        const v = Reflect.get(t, k)
        return typeof v === 'function' ? v.bind(t) : v
      },
    })
  })
}
/** ResizeObserver stand-in: `resize()` reports every observed element (a span change resizes the cards) */
const observers = new Set<{ cb: ResizeObserverCallback; els: Set<Element> }>()
class FakeRO {
  o: { cb: ResizeObserverCallback; els: Set<Element> }
  constructor(cb: ResizeObserverCallback) { observers.add((this.o = { cb, els: new Set() })) }
  observe(el: Element) { this.o.els.add(el) }
  unobserve(el: Element) { this.o.els.delete(el) }
  disconnect() { this.o.els.clear() }
}
const resize = () =>
  act(() => {
    for (const o of observers) o.cb([...o.els].map((target) => ({ target, borderBoxSize: [{ blockSize: 120, inlineSize: 100 }] })) as never, {} as never)
  })
const scrollTo = (top: number) => {
  const sc = document.querySelector<HTMLElement>('.cards')!
  Object.defineProperty(sc, 'scrollTop', { value: top, configurable: true, writable: true }) // the window's scroll anchoring may set it
  Object.defineProperty(sc, 'clientHeight', { value: 800, configurable: true })
  fireEvent.scroll(sc)
}

// a grid theme (tiles.css spans cards there); with no card mounted the window reads the grid's --card-span
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeRO)
  document.documentElement.dataset.grid = 'faint'
})
afterEach(() => {
  delete document.documentElement.dataset.grid
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  observers.clear()
})

const view = () =>
  render(
    <DndShell>
      <div className="cards">
        <LinkTiles links={mk(1000)} settings={useLibrary.getState().collection.settings} selectedId={null} onSelect={() => {}} style="tile" fields={['icon', 'domain', 'tags']} canDrag />
      </div>
    </DndShell>,
  )

/** the window at row 100 and at the end: rows of `cols` cards, continuous, the last card mounted at End */
function expectRows(cols: number, stride: number) {
  act(() => scrollTo(stride * 100))
  const shown = options().map(index)
  expect(shown[0] % cols).toBe(0) // the window starts on a row
  expect(shown).toContain(100 * cols) // row 100 is what the scroll reached
  for (let i = 1; i < shown.length; i++) expect(shown[i]).toBe(shown[i - 1] + 1) // no gap inside the window
  act(() => scrollTo(stride * Math.ceil(1000 / cols)))
  expect(document.getElementById('row-l_999')).toBeInTheDocument() // End lands
}

describe.each([
  ['Comfortable', '168px', 168],
  ['Compact', '96px', 96],
  ['Spacious', 'auto', 120],
])('windowed cards at %s density', (_d, rows, stride) => {
  test.each([2, 3])('--card-span %i set before load: rows of 6 / span cards', (span) => {
    spanGrid(span, rows)
    view()
    expectRows(6 / span, stride)
  })

  test.each([2, 3])('--card-span changed to %i at runtime: the window re-counts its rows', (span) => {
    spanGrid(1, rows)
    view()
    expectRows(6, stride)
    act(() => scrollTo(0)) // jsdom rects ignore scrolling: measure at the top, as the grid's offset is read there
    grid.span = span
    resize()
    expectRows(6 / span, stride)
  })
})
