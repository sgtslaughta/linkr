// P2-036 (Q5): a card spanning 2 or 3 tracks (--card-span) puts fewer cards in a row; the window counts rows of cards.
import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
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

/** jsdom lays nothing out: give the grid 6 tracks and every card a span; rows are the 120px guess. */
function spanGrid(span: number) {
  const orig = window.getComputedStyle
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, p) => {
    const cs = orig(el, p)
    return new Proxy(cs, {
      get(t, k) {
        if (k === 'gridTemplateColumns' && el.classList.contains('tiles')) return '1fr 1fr 1fr 1fr 1fr 1fr'
        if (k === 'gridColumnStart' && el.classList.contains('tile')) return `span ${span}`
        const v = Reflect.get(t, k)
        return typeof v === 'function' ? v.bind(t) : v
      },
    })
  })
}
const scrollTo = (top: number) => {
  const sc = document.querySelector<HTMLElement>('.cards')!
  Object.defineProperty(sc, 'scrollTop', { value: top, configurable: true })
  Object.defineProperty(sc, 'clientHeight', { value: 800, configurable: true })
  fireEvent.scroll(sc)
}
const rowsOf = (g: HTMLElement) => (g.style.height ? Number.parseFloat(g.style.height) / 120 : Number(g.style.gridRow.replace('span ', '')))

afterEach(() => vi.restoreAllMocks())

describe.each([2, 3])('windowed cards at --card-span %i', (span) => {
  const cols = 6 / span
  const view = (n: number) =>
    render(
      <DndShell>
        <div className="cards">
          <LinkTiles links={mk(n)} settings={useLibrary.getState().collection.settings} selectedId={null} onSelect={() => {}} style="tile" fields={['icon', 'domain', 'tags']} canDrag />
        </div>
      </DndShell>,
    )

  test('mid-list scroll shows the rows at that height: no jump, no blank gap, rows add up', () => {
    spanGrid(span)
    view(1000)
    const rows = Math.ceil(1000 / cols)
    act(() => scrollTo(120 * 100))
    const shown = options().map(index)
    expect(shown[0] % cols).toBe(0) // the window starts on a row
    expect(shown).toContain(100 * cols) // row 100 is what the scroll reached
    for (let i = 1; i < shown.length; i++) expect(shown[i]).toBe(shown[i - 1] + 1) // continuous: no gap inside the window
    const spacers = [...document.querySelectorAll<HTMLElement>('.tiles-gap')].map(rowsOf).reduce((a, b) => a + b, 0)
    expect(shown.length / cols + spacers).toBe(rows)
  })

  test('scrolled to the end, the last card is mounted', () => {
    spanGrid(span)
    view(1000)
    act(() => scrollTo(120 * Math.ceil(1000 / cols)))
    expect(document.getElementById('row-l_999')).toBeInTheDocument()
  })
})
