import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { emptyCollection, type Link } from '../../model/types'
import { addGroup, findGroup } from '../../model/tree'
import { useLibrary } from '../../store/library'
import { DndShell, isDragging, onDragEnd } from '../Dnd'
import { Shell } from '../Shell'
import { useSelection } from '../selection/store'
import { LinkTiles } from './LinkTiles'
import { EST_FREEZE, estimate, frozenEst, heightOf, pxRange, rowRange, rowTops, segments, slotsOf, WINDOW_ABOVE } from './tileWindow'

const T = '2026-01-01T00:00:00.000Z'
const mk = (n: number): Link[] => Array.from({ length: n }, (_, i) => ({ id: `l_${i}`, url: `https://s${i % 9}.example/${i}`, title: `Link ${i}`, added: T, updated: T }))
const options = () => document.querySelectorAll('.tiles:not(.tiles-probe) > .tile')

describe('window math', () => {
  test('rowRange: viewport rows plus overscan, clamped', () => {
    expect(rowRange(1000, { stride: 100, off: 16 }, 0, 500)).toEqual([0, 7])
    expect(rowRange(1000, { stride: 100, off: 16 }, 5016, 500)).toEqual([48, 57])
    expect(rowRange(10, { stride: 100, off: 16 }, 5000, 500)).toEqual([10, 10])
  })
  test('segments merge the window with the kept rows', () => {
    expect(segments([10, 14], [3, 12, 13, 40], 100)).toEqual([[3, 4], [10, 14], [40, 41]])
    expect(segments([0, 0], [-1, 200], 100)).toEqual([])
  })
  test('measured rows: tops add heights and gaps, unmeasured rows take the estimate', () => {
    const tops = rowTops(4, (r) => ({ 0: 100, 2: 300 })[r], 50, 10)
    expect([...tops]).toEqual([0, 110, 170, 480, 540])
  })
  test('measured heights follow their row through a sort, a filter and an insert above', () => {
    const links = mk(6)
    const sizes = new Map([['l_2', 300], ['l_4', 200]]) // rows of 2: [0,1] [2,3] [4,5]
    expect([0, 1, 2].map(heightOf(links, 2, sizes))).toEqual([undefined, 300, 200])
    expect([0, 1, 2].map(heightOf([...links].reverse(), 2, sizes))).toEqual([undefined, undefined, undefined]) // other rows now: a stale row is not reused
    expect([0, 1, 2].map(heightOf([mk(1)[0], ...links.slice(0, 1), ...links.slice(1)], 2, sizes))).toEqual([undefined, undefined, undefined]) // an insert moves the row starts
    expect([0, 1].map(heightOf(links.slice(2), 2, sizes))).toEqual([300, 200]) // rows above filtered out: the same rows keep theirs
  })
  test('pxRange: rows overlapping the viewport plus the pixel overscan', () => {
    const tops = rowTops(100, () => undefined, 100, 0)
    expect(pxRange(tops, 5000, 5600)).toEqual([46, 61])
    expect(pxRange(tops, 0, 500)).toEqual([0, 10])
  })
  test('slotsOf with heights: a px spacer for each run left out', () => {
    expect(slotsOf([[1, 2]], 1, 5, 5, (a, b) => (b - a) * 90)).toEqual([{ px: 90 }, { i: 1 }, { px: 270 }])
  })
  test('slotsOf: links by index, spacers span the rows left out', () => {
    expect(slotsOf([[1, 2], [4, 5]], 2, 9, 5)).toEqual([{ spacer: 1 }, { i: 2 }, { i: 3 }, { spacer: 2 }, { i: 8 }])
  })
})

function tiles(links: Link[], selectedId: string | null = null, canDrag = true) {
  return (
    <DndShell>
      <div className="cards">
      <LinkTiles links={links} settings={useLibrary.getState().collection.settings} selectedId={selectedId} onSelect={() => {}} style="tile" fields={['icon', 'domain', 'tags']} canDrag={canDrag} />
      </div>
    </DndShell>
  )
}

describe('LinkTiles windowing', () => {
  test('up to the threshold every card renders, with no windowing marks', () => {
    render(tiles(mk(WINDOW_ABOVE)))
    expect(options()).toHaveLength(WINDOW_ABOVE)
    expect(screen.getByRole('grid')).not.toHaveAttribute('data-count')
    expect(screen.getByRole('grid')).not.toHaveAttribute('aria-rowcount')
  })

  test('10000 links render fewer than 100 cards; each knows its place among all', () => {
    render(tiles(mk(10000)))
    expect(options().length).toBeGreaterThan(0)
    expect(options().length).toBeLessThan(100)
    expect(screen.getByRole('grid')).toHaveAttribute('data-count', '10000')
    expect(screen.getByRole('grid')).toHaveAttribute('aria-rowcount', '10000')
    expect(options()[0]).toHaveAttribute('aria-rowindex', '1')
    expect(options()[3]).toHaveAttribute('aria-rowindex', '4')
  })

  test('the selected card stays mounted far outside the window, in place order', () => {
    render(tiles(mk(10000), 'l_9000'))
    const sel = document.getElementById('row-l_9000')!
    expect(sel).toHaveAttribute('aria-selected', 'true')
    expect(sel).toHaveAttribute('aria-rowindex', '9001')
    expect(screen.getByRole('grid')).toHaveAttribute('aria-activedescendant', 'row-l_9000')
    expect(options().length).toBeLessThan(100)
    expect(document.querySelectorAll('.tiles-gap')).toHaveLength(2) // window, gap, selected, gap
  })

  test('a spacer is hidden from assistive tech and does not break the option count', () => {
    render(tiles(mk(1000), 'l_500'))
    for (const g of document.querySelectorAll('.tiles-gap')) {
      expect(g).toHaveAttribute('aria-hidden', 'true')
      expect(g).toHaveAttribute('role', 'none')
    }
    expect(screen.getAllByRole('row').length).toBe(options().length)
  })

  /** jsdom lays nothing out: 1 column, rows of 120px, an 800px viewport; scroll the .cards box there. */
  const scrollTo = (top: number) => {
    const sc = document.querySelector<HTMLElement>('.cards')!
    Object.defineProperty(sc, 'scrollTop', { value: top, configurable: true })
    Object.defineProperty(sc, 'clientHeight', { value: 800, configurable: true })
    fireEvent.scroll(sc)
  }
  /** rows a spacer stands for: measured rows are 120 (the guess) in jsdom */
  const rowsOf = (g: HTMLElement) => (g.style.height ? Number.parseFloat(g.style.height) / 120 : Number(g.style.gridRow.replace('span ', '')))
  const spans = () => [...document.querySelectorAll<HTMLElement>('.tiles-gap')].map(rowsOf)

  test('spacers plus mounted rows always add up to every row, and the last spacer is exact', () => {
    render(tiles(mk(1000)))
    for (const top of [0, 120 * 500, 120 * 990]) {
      act(() => scrollTo(top))
      const mounted = options().length
      expect(mounted + spans().reduce((a, b) => a + b, 0)).toBe(1000)
    }
    act(() => scrollTo(120 * 500))
    const last = rowsOf(document.querySelector<HTMLElement>('.tiles-gap:last-child')!)
    expect(last).toBe(1000 - 1 - Number(options()[options().length - 1].getAttribute('aria-rowindex')) + 1)
  })

  test('the focused card stays mounted when the window moves far away', () => {
    render(tiles(mk(10000)))
    act(() => scrollTo(120 * 5000))
    const mid = document.getElementById('row-l_5000')!
    expect(mid).toBeInTheDocument()
    act(() => mid.querySelector<HTMLElement>('.grip')!.focus())
    act(() => scrollTo(0))
    expect(document.getElementById('row-l_5000')).toBeInTheDocument()
    expect(document.getElementById('row-l_0')).toBeInTheDocument()
    expect(options().length).toBeLessThan(100)
  })

  test('a card that is not focused or selected leaves when the window moves on', () => {
    render(tiles(mk(10000)))
    act(() => scrollTo(120 * 5000))
    act(() => scrollTo(0))
    expect(document.getElementById('row-l_5000')).toBeNull()
  })

  test('the dragged card stays mounted when the window moves far away, and drags still reorder visible cards', async () => {
    const c = emptyCollection()
    const gid = addGroup(c, null, 'Big')
    c.groups[0].links = mk(1000)
    act(() => {
      useLibrary.getState().load(c)
      useLibrary.getState().select({ groupId: gid, linkId: null })
    })
    const user = userEvent.setup()
    render(tiles(findGroup(useLibrary.getState().collection, gid)!.links))
    act(() => scrollTo(120 * 500))
    const grip = within(document.getElementById('row-l_500')!).getByRole('button', { name: /^Drag Link 500$/ })
    grip.focus()
    await user.keyboard(' ')
    expect(isDragging()).toBe(true)
    act(() => {
      grip.blur()
      scrollTo(0)
    })
    expect(document.getElementById('row-l_500')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(isDragging()).toBe(false)
    act(() => scrollTo(0))
    expect(document.getElementById('row-l_500')).toBeNull()
    act(() => onDragEnd({ active: { id: 'l_0' }, over: { id: 'l_2' } }))
    expect(findGroup(useLibrary.getState().collection, gid)!.links.slice(0, 3).map((l) => l.id)).toEqual(['l_1', 'l_2', 'l_0'])
  })
})

describe('scroll anchor', () => {
  afterEach(() => vi.restoreAllMocks())
  /** card i sits at content y = 100 + 120 i + shift (cards from `from` on); the scroller is at `st`, clamped like a browser's */
  function mockLayout(n = 1000) {
    const st = { top: 0, shift: 0, from: 0 }
    const max = () => 100 + 120 * n + st.shift - 800
    const sc = document.querySelector<HTMLElement>('.cards')!
    Object.defineProperty(sc, 'scrollTop', { get: () => (st.top = Math.min(st.top, max())) /* a browser keeps the clamp */, set: (v: number) => void (st.top = Math.max(0, Math.min(v, max()))), configurable: true })
    Object.defineProperty(sc, 'scrollHeight', { get: () => max() + 800, configurable: true })
    Object.defineProperty(sc, 'clientHeight', { value: 800, configurable: true })
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const idx = this.matches('.tile') ? Number(this.getAttribute('aria-rowindex')) - 1 : -1
      const top = idx >= 0 ? 100 + 120 * idx + (idx >= st.from ? st.shift : 0) - sc.scrollTop : 0
      return { top, bottom: top + (idx >= 0 ? 120 : 800), left: 0, right: 0, width: 0, height: 120, x: 0, y: top, toJSON: () => ({}) }
    })
    return st
  }

  test('a layout change above the first visible card moves the scroll by the same amount', () => {
    const { rerender } = render(tiles(mk(1000)))
    const st = mockLayout()
    act(() => {
      st.top = 120 * 500
      fireEvent.scroll(document.querySelector('.cards')!)
    })
    const at = st.top
    st.shift = 30 // rows above were measured taller: everything below moved down
    rerender(tiles(mk(1000)))
    expect(st.top).toBe(at + 30)
    rerender(tiles(mk(1000))) // settled: nothing more to correct
    expect(st.top).toBe(at + 30)
    vi.restoreAllMocks()
  })

  const scrolled = (st: { top: number }, top: number) =>
    act(() => {
      st.top = top
      fireEvent.scroll(document.querySelector('.cards')!)
    })
  const sc = () => document.querySelector<HTMLElement>('.cards')!
  const max = () => sc().scrollHeight - sc().clientHeight
  /** the card's top in the viewport */
  const at = (id: string) => document.getElementById(`row-${id}`)!.getBoundingClientRect().top

  test('after End, rows above changing height keep the last card in view, at the bottom', () => {
    const { rerender } = render(tiles(mk(1000), 'l_999'))
    const st = mockLayout()
    scrolled(st, max())
    for (const shift of [-3000, 4000, 2500]) {
      st.shift = shift // the estimate for the rows above changed: they shrank, then grew (a shrink clamps the scroll)
      rerender(tiles(mk(1000), 'l_999'))
      expect(sc().scrollTop).toBe(max())
      expect(at('l_999')).toBe(800 - 120)
    }
  })

  test('End on 10k cards: the last card stays in view when the first measured rows move the estimate (P3-012)', () => {
    // a ResizeObserver we fire by hand; jsdom has none
    const obs: { cb: ResizeObserverCallback; els: Element[] }[] = []
    vi.stubGlobal('ResizeObserver', class {
      o: { cb: ResizeObserverCallback; els: Element[] }
      constructor(cb: ResizeObserverCallback) { obs.push((this.o = { cb, els: [] })) }
      observe(el: Element) { this.o.els.push(el) }
      unobserve() {}
      disconnect() {}
    })
    const st = { top: 0, jit: 0 }
    const { rerender } = render(tiles(mk(10000), 'l_9999'))
    // a stacking layout: spacers at their px height, cards 120 tall, from content y 100; ul top jitters by `jit` (sub-px at a large scroll)
    const tall = (el: Element) => (el.classList.contains('tiles-gap') ? Number.parseFloat((el as HTMLElement).style.height) || 0 : 120)
    const ul = () => document.querySelector('.tiles')!
    const height = () => [...ul().children].reduce((a, el) => a + tall(el), 100)
    const max = () => Math.max(0, height() - 800)
    Object.defineProperty(sc(), 'scrollTop', { get: () => Math.min(st.top, max()), set: (v: number) => void (st.top = Math.max(0, Math.min(v, max()))), configurable: true })
    Object.defineProperty(sc(), 'scrollHeight', { get: () => height(), configurable: true })
    Object.defineProperty(sc(), 'clientHeight', { value: 800, configurable: true })
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      let top = 0
      let h = 800
      if (this === ul()) top = 100 - sc().scrollTop + st.jit
      else if (this.parentElement === ul()) {
        let y = 100
        for (let e = this.previousElementSibling; e; e = e.previousElementSibling) y += tall(e)
        top = y - sc().scrollTop
        h = tall(this)
      }
      return { top, bottom: top + h, left: 0, right: 0, width: 0, height: h, x: 0, y: top, toJSON: () => ({}) }
    })
    rerender(tiles(mk(10000), 'l_9999'))
    scrolled(st, max()) // End scrolled the last card into view
    const y = at('l_9999')
    expect(y).toBeGreaterThanOrEqual(0)
    expect(y + 120).toBeLessThanOrEqual(800)
    // the cards there measure taller than the guess: the estimate for every row above grows, and the grid's offset moves a hair
    const cards = obs.find((o) => o.els.some((el) => el.classList.contains('tile')))!
    st.jit = 0.3
    act(() => cards.cb(cards.els.map((target) => ({ target, borderBoxSize: [{ blockSize: 200, inlineSize: 0 }] }) as unknown as ResizeObserverEntry), {} as ResizeObserver))
    expect(at('l_9999')).toBe(y)
    vi.unstubAllGlobals()
  })

  test('P3-092: at End, the bottom stays pinned through layout changes until the user scrolls', () => {
    const obs: { cb: ResizeObserverCallback; els: Element[] }[] = []
    vi.stubGlobal('ResizeObserver', class {
      o: { cb: ResizeObserverCallback; els: Element[] }
      constructor(cb: ResizeObserverCallback) { obs.push((this.o = { cb, els: [] })) }
      observe(el: Element) { this.o.els.push(el) }
      unobserve() {}
      disconnect() {}
    })
    const { rerender } = render(tiles(mk(1000)))
    const st = mockLayout()
    rerender(tiles(mk(1000)))
    scrolled(st, max())
    const box = obs.find((o) => o.els.includes(sc()))!
    for (const shift of [3000, 9000, -2000, 12000]) {
      // a resize or density switch: the rows grow, the scroller's observer notes the scroll first, then React lays out
      st.shift = shift
      act(() => box.cb([], {} as ResizeObserver))
      rerender(tiles(mk(1000)))
      expect(sc().scrollTop).toBe(max())
    }
    scrolled(st, 120 * 300) // the user scrolls up: let go
    st.shift += 500
    rerender(tiles(mk(1000)))
    expect(sc().scrollTop).toBe(120 * 300 + 500) // anchored to the card in view now, not the bottom
    vi.unstubAllGlobals()
  })

  test('P3-092: a jump the pin did not make (Home, a far pick) lets go before its scroll event', () => {
    const { rerender } = render(tiles(mk(1000), 'l_999'))
    const st = mockLayout()
    scrolled(st, max())
    st.top = 0 // Home: scrollIntoView to the top; the render comes before the scroll event
    rerender(tiles(mk(1000), 'l_0'))
    expect(sc().scrollTop).toBe(0)
    st.top = 120 * 500 // a far pick from search or the palette
    rerender(tiles(mk(1000), 'l_500'))
    expect(sc().scrollTop).toBe(120 * 500)
  })

  test('at the bottom with no selection, it stays at the bottom', () => {
    const { rerender } = render(tiles(mk(1000)))
    const st = mockLayout()
    scrolled(st, max())
    st.from = 999 // the last row, below the first visible card, grows: only pinning keeps the bottom
    for (const shift of [500, 900]) {
      st.shift = shift
      rerender(tiles(mk(1000)))
      expect(sc().scrollTop).toBe(max())
    }
  })

  test('a selected card in view stays put while rows between it and the first visible card change', () => {
    const { rerender } = render(tiles(mk(1000), 'l_500'))
    const st = mockLayout()
    scrolled(st, 120 * 498) // l_497 is the first visible card, l_500 is at 340
    const y = at('l_500')
    st.from = 499 // row 498 grew: l_499 on moved down
    st.shift = 200
    rerender(tiles(mk(1000), 'l_500'))
    expect(at('l_500')).toBe(y)
    st.from = 0 // then everything above moved up
    st.shift = -5000
    rerender(tiles(mk(1000), 'l_500'))
    expect(at('l_500')).toBe(y)
  })

  test('at the top it stays at the top', () => {
    const { rerender } = render(tiles(mk(1000)))
    const st = mockLayout()
    scrolled(st, 0)
    st.from = 1
    st.shift = 300
    rerender(tiles(mk(1000)))
    expect(sc().scrollTop).toBe(0)
  })

  test('the estimate freezes once enough rows are measured', () => {
    const sizes = new Map(Array.from({ length: EST_FREEZE - 1 }, (_, i) => [`l_${i}`, 100]))
    expect(frozenEst(sizes, 0)).toBe(0) // not yet: unmeasured rows take the average
    expect(estimate(new Map([...sizes, ['a', 300]]), 0)).toBe(110)
    const enough = new Map([...sizes, ['l_y', 100]])
    expect(frozenEst(enough, 0)).toBe(100) // the 20th row fixes it
    expect(frozenEst(new Map([...enough, ['l_x', 1100]]), 100)).toBe(100) // then a tall row moves only itself
    expect(estimate(new Map([...enough, ['l_x', 1100]]), 100)).toBe(100)
  })

  test('scrolling itself is not corrected', () => {
    render(tiles(mk(1000)))
    const st = mockLayout()
    act(() => {
      st.top = 120 * 300
      fireEvent.scroll(document.querySelector('.cards')!)
    })
    const at = st.top
    act(() => {
      st.top = at - 480
      fireEvent.scroll(document.querySelector('.cards')!)
    })
    expect(st.top).toBe(at - 480)
    vi.restoreAllMocks()
  })
})

describe('keyboard in a 10k Cards list', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
    localStorage.clear()
    const c = emptyCollection()
    const gid = addGroup(c, null, 'Big')
    c.groups[0].links = mk(10000)
    act(() => {
      useLibrary.getState().load(c)
      useLibrary.getState().select({ groupId: gid, linkId: null })
    })
  })

  test('j walks to the 500th link; it is mounted, selected and scrolled to', () => {
    // start at the 381st link: 119 presses still walk well past the mounted window (< 100 cards), at a quarter of the renders
    act(() => useLibrary.getState().select({ groupId: useLibrary.getState().selection.groupId, linkId: 'l_380' }))
    render(<Shell />)
    const list = screen.getByRole('grid')
    list.focus()
    for (let k = 0; k < 119; k++) fireEvent.keyDown(list, { key: 'j' })
    expect(useLibrary.getState().selection.linkId).toBe('l_499')
    const el = document.getElementById('row-l_499')!
    expect(el).toHaveAttribute('aria-selected', 'true')
    expect(el).toHaveAttribute('aria-rowindex', '500')
    expect(options().length).toBeLessThan(100)
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(el)
  }, 60_000) // 119 renders of a 10k list

  test('End and Home reach the last and first links, mounted', () => {
    render(<Shell />)
    const list = screen.getByRole('grid')
    list.focus()
    fireEvent.keyDown(list, { key: 'End' })
    expect(useLibrary.getState().selection.linkId).toBe('l_9999')
    expect(document.getElementById('row-l_9999')).toHaveAttribute('aria-rowindex', '10000')
    fireEvent.keyDown(list, { key: 'Home' })
    expect(useLibrary.getState().selection.linkId).toBe('l_0')
    expect(document.getElementById('row-l_0')).toBeInTheDocument()
    expect(options().length).toBeLessThan(100)
  })

  test('ArrowDown walks past the mounted cards to the 21st link', () => {
    render(<Shell />)
    const list = screen.getByRole('grid')
    list.focus()
    fireEvent.keyDown(list, { key: 'Home' })
    for (let k = 0; k < 20; k++) fireEvent.keyDown(list, { key: 'ArrowDown' })
    expect(useLibrary.getState().selection.linkId).toBe('l_20') // 1 column in jsdom
    expect(document.getElementById('row-l_20')).toHaveAttribute('aria-rowindex', '21')
  })

  test('Shift+ArrowDown extends the range past the mounted cards', () => {
    render(<Shell />)
    const list = screen.getByRole('grid')
    list.focus()
    fireEvent.keyDown(list, { key: 'Home' })
    for (let k = 0; k < 40; k++) fireEvent.keyDown(list, { key: 'ArrowDown', shiftKey: true })
    expect(useLibrary.getState().selection.linkId).toBe('l_40')
    expect(useSelection.getState().ids.size).toBe(41)
  })

  test('a sorted group windows in its sorted order', () => {
    act(() => useLibrary.getState().edit((d) => void (d.groups[0].sort = 'title')))
    render(<Shell />)
    expect(document.getElementById('row-l_0')).toHaveAttribute('aria-rowindex', '1')
    expect(screen.getByLabelText('Sort')).toHaveValue('title')
  })
})
