import { useCallback, useLayoutEffect, useMemo, useRef, useState, type FocusEvent } from 'react'
import { flushSync } from 'react-dom'
import { useDndContext } from '@dnd-kit/core'
import type { Id, Link } from '../../model/types'

/** The Cards view windows above this many links (like the table). */
export const WINDOW_ABOVE = 200
/** Rows rendered past the viewport, each side (fixed rows). */
const OVERSCAN = 2
/** Pixels rendered past the viewport, each side (measured rows). */
const OVERSCAN_PX = 400
/** Used until rows are measured (and in jsdom, which lays nothing out). */
const GUESS_ROW = 120
const GUESS_VIEW = 800

interface Geo {
  cols: number
  /** the row gap */
  gap: number
  /** a theme that fixes the row height (grid-auto-rows in px): every row is this tall; else 0 and rows size to their cards */
  fixed: number
  /** the first row's top inside the scroller */
  off: number
}

/** One thing to render: a link by index, or a spacer for the rows left out (`spacer` rows of a fixed grid, or `px` height). */
export type Slot = { i: number } | { spacer: number } | { px: number }

const NONE: ReadonlyMap<Id, number> = new Map()
const px = (v: string) => (Number.parseFloat(v) || 0)

/** Rows `[a, b)` that overlap the viewport, padded by the overscan (fixed row height `stride`). */
export function rowRange(total: number, g: { stride: number; off: number }, top: number, vh: number): [number, number] {
  const a = Math.min(total, Math.max(0, Math.floor((top - g.off) / g.stride) - OVERSCAN))
  const b = Math.min(total, Math.ceil((top + vh - g.off) / g.stride) + OVERSCAN)
  return [a, Math.max(a, b)]
}

/** Tops of every row (and the end) from measured row heights; an unmeasured row counts as `est`. */
export function rowTops(total: number, height: (row: number) => number | undefined, est: number, gap: number): Float64Array {
  const t = new Float64Array(total + 1)
  for (let r = 0; r < total; r++) t[r + 1] = t[r] + (height(r) ?? est) + gap
  return t
}

/** Measured heights follow the content: a row's height is kept under its first link, so a sort, filter or insert keeps them. */
export const heightOf = (links: Link[], cols: number, sizes: ReadonlyMap<Id, number>) => (row: number) => sizes.get(links[row * cols]?.id)

/** Rows `[a, b)` that overlap [top, bottom] (relative to the first row), padded by the overscan. */
export function pxRange(tops: Float64Array, top: number, bottom: number): [number, number] {
  const total = tops.length - 1
  const find = (y: number) => {
    let lo = 0
    let hi = total
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (tops[mid] <= y) lo = mid + 1
      else hi = mid
    }
    return lo // the first row whose top is past y
  }
  const a = Math.max(0, find(top - OVERSCAN_PX) - 1)
  return [a, Math.max(a, Math.min(total, find(bottom + OVERSCAN_PX)))]
}

/** Row segments `[from, to)` to mount: the window plus the rows of kept links, merged and sorted. */
export function segments(window: [number, number], keep: number[], total: number): [number, number][] {
  const all: [number, number][] = [window, ...keep.filter((r) => r >= 0 && r < total).map((r): [number, number] => [r, r + 1])]
  all.sort((x, y) => x[0] - y[0])
  const out: [number, number][] = []
  for (const s of all) {
    if (s[1] <= s[0]) continue
    const last = out[out.length - 1]
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1])
    else out.push([s[0], s[1]])
  }
  return out
}

/**
 * The slots to render for those segments: link indexes, with a spacer for every run of rows left out.
 * `height(from, to)` gives a run's height in px (measured rows); without it a spacer spans its rows.
 */
export function slotsOf(segs: [number, number][], cols: number, count: number, total: number, height?: (from: number, to: number) => number): Slot[] {
  const out: Slot[] = []
  const gap = (from: number, to: number) => out.push(height ? { px: height(from, to) } : { spacer: to - from })
  let at = 0
  for (const [from, to] of segs) {
    if (from > at) gap(at, from)
    for (let i = from * cols; i < Math.min(count, to * cols); i++) out.push({ i })
    at = to
  }
  if (total > at) gap(at, total)
  return out
}

/**
 * Windowing for the Cards grid. Rows keep their own height: each mounted row is measured (ResizeObserver),
 * the heights are cached by row, and unmeasured rows count as the average of those seen, so no card is ever
 * cut or padded. Spacers stand in for the rows left out. A theme that fixes the row height (grid-auto-rows in
 * px) keeps it, and spacers span its rows. The selected link, the focused card and the dragged card stay mounted.
 * `lockKey` changes whatever alters card heights or column count (layout, fields): the cache is dropped.
 */
export function useTileWindow(links: Link[], selectedId: Id | null, lockKey: string) {
  const ref = useRef<HTMLDivElement | null>(null)
  const on = links.length > WINDOW_ABOVE
  const [geo, setGeo] = useState<Geo | null>(null)
  const [win, setWin] = useState<[number, number]>([0, 0])
  const [view, setView] = useState({ top: 0, vh: GUESS_VIEW })
  const [cache, setCache] = useState<{ key: string; map: ReadonlyMap<Id, number> }>({ key: '', map: NONE })
  const [focusId, setFocusId] = useState<Id | null>(null)
  const [anchorRow, setAnchorRow] = useState(-1) // the first visible row stays mounted while the heights above it change
  const dragId = useDndContext().active?.id
  const count = links.length

  const measure = useCallback(() => {
    const ul = ref.current
    const sc = ul?.closest<HTMLElement>('.cards')
    if (!ul || !sc) return
    const cs = getComputedStyle(ul)
    const cols = cs.gridTemplateColumns.split(' ').filter((t) => t && t !== 'none').length || 1
    const next = { cols, gap: px(cs.rowGap), fixed: px(cs.gridAutoRows), off: ul.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop + px(cs.paddingTop) }
    setGeo((g) => (g && g.cols === next.cols && g.gap === next.gap && g.fixed === next.fixed && g.off === next.off ? g : next))
  }, [])

  useLayoutEffect(() => {
    if (on) measure()
  }, [on, measure, lockKey])

  const fixed = geo?.fixed ?? 0
  // row heights are good for one layout and column count only
  const key = `${lockKey}|${geo?.cols}|${geo?.gap}|${fixed}`
  const sizes = cache.key === key ? cache.map : NONE
  // follow the scroller: only a change of what is rendered re-renders
  useLayoutEffect(() => {
    const sc = ref.current?.closest<HTMLElement>('.cards')
    if (!on || !sc || !geo) return
    const update = () => {
      const vh = sc.clientHeight || GUESS_VIEW
      if (fixed) {
        const w = rowRange(Math.ceil(count / geo.cols), { stride: fixed + geo.gap, off: geo.off }, sc.scrollTop, vh)
        setWin((p) => (p[0] === w[0] && p[1] === w[1] ? p : w))
      } else {
        const top = Math.floor(sc.scrollTop / 32) * 32 // a few px of scroll don't change the rows
        setView((v) => (v.top === top && v.vh === vh ? v : { top, vh }))
      }
    }
    update()
    sc.addEventListener('scroll', update, { passive: true })
    // a resize can change the columns and wrapped heights: measure again (the old rows stay up meanwhile)
    let width = sc.clientWidth
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => (sc.clientWidth !== width ? ((width = sc.clientWidth), measure()) : update()))
    ro?.observe(sc)
    return () => {
      sc.removeEventListener('scroll', update)
      ro?.disconnect()
    }
  }, [on, geo, fixed, count, measure])

  const total = geo ? Math.ceil(count / geo.cols) : 0
  const est = useMemo(() => {
    let sum = 0
    for (const h of sizes.values()) sum += h
    return sizes.size ? sum / sizes.size : GUESS_ROW
  }, [sizes])
  const tops = useMemo(() => (geo && !fixed ? rowTops(total, heightOf(links, geo.cols, sizes), est, geo.gap) : null), [geo, fixed, total, sizes, est, links])
  const slots = useMemo((): Slot[] | null => {
    if (!on) return null
    const at = (id: Id | null | undefined) => (id == null ? -1 : links.findIndex((l) => l.id === id))
    const kept = [at(selectedId), at(focusId), at(dragId as Id | undefined)].filter((i) => i >= 0)
    if (!geo) {
      // unmeasured: a guess at the first screen, no spacers
      const n = Math.min(count, Math.ceil(GUESS_VIEW / GUESS_ROW) * 3)
      return [...new Set([...Array.from({ length: n }, (_, i) => i), ...kept])].sort((x, y) => x - y).map((i) => ({ i }))
    }
    const keep = [...kept.map((i) => Math.floor(i / geo.cols)), anchorRow]
    if (tops) {
      const w = pxRange(tops, view.top - geo.off, view.top - geo.off + view.vh)
      return slotsOf(segments(w, keep, total), geo.cols, count, total, (a, b) => Math.max(0, tops[b] - tops[a] - geo.gap))
    }
    return slotsOf(segments(win, keep, total), geo.cols, count, total)
  }, [on, geo, tops, view, win, links, count, selectedId, focusId, dragId, total, anchorRow])

  // One ResizeObserver for the grid's life; cards join and leave through their ref (Card `measure`).
  // A card is as tall as its row (cards stretch); the height is kept under the row's first link.
  const latest = useRef({ links, cols: 1, fixed: 0, key })
  useLayoutEffect(() => void (latest.current = { links, cols: geo?.cols ?? 1, fixed, key }))
  const ro = useRef<ResizeObserver | null>(null)
  const observe = useCallback((el: HTMLElement | null) => {
    if (!el || typeof ResizeObserver === 'undefined') return
    ro.current ??= new ResizeObserver((es) => {
      const { links: ls, cols, fixed: fx, key: k } = latest.current
      if (fx) return
      const seen = new Map<Id, number>()
      for (const e of es) {
        const pos = Number((e.target as HTMLElement).getAttribute('aria-rowindex'))
        const h = Math.ceil(e.borderBoxSize?.[0]?.blockSize ?? (e.target as HTMLElement).offsetHeight)
        const first = ls[Math.floor((pos - 1) / cols) * cols]
        if (pos > 0 && h > 0 && first) seen.set(first.id, h)
      }
      // the layout effect below puts the scroll back before anything is painted
      flushSync(() =>
        setCache((p) => {
          const was = p.key === k ? p.map : NONE
          let next: Map<Id, number> | null = null
          for (const [id, h] of seen) if (was.get(id) !== h) (next ??= new Map(was)).set(id, h)
          if (!next) return p
          if (next.size > ls.length) {
            const live = new Set(ls.map((l) => l.id)) // rows of links that are gone
            for (const id of next.keys()) if (!live.has(id)) next.delete(id)
          }
          return { key: k, map: next }
        }),
      )
    })
    ro.current.observe(el)
    return () => ro.current?.unobserve(el)
  }, [])
  useLayoutEffect(() => () => ro.current?.disconnect(), [])

  // Own scroll anchoring (the browser's is off for a windowed grid, see tiles.css): when rows measured above the
  // first visible card change the layout, scroll by the card's move so it stays where the eye has it.
  const anchor = useRef<{ id: string; y: number } | null>(null)
  useLayoutEffect(() => {
    const ul = ref.current
    const sc = ul?.closest<HTMLElement>('.cards')
    if (!on || !ul || !sc || fixed) return void (anchor.current = null)
    const hold = (el: Element | null) => setAnchorRow(el ? Math.floor((Number(el.getAttribute('aria-rowindex')) - 1) / (latest.current.cols || 1)) : -1)
    const sTop = sc.getBoundingClientRect().top
    const y = (el: Element) => el.getBoundingClientRect().top - sTop + sc.scrollTop
    const prev = anchor.current
    const was = prev && document.getElementById(prev.id)
    if (prev && was && ul.contains(was)) {
      const d = y(was) - prev.y
      if (Math.abs(d) > 0.5) sc.scrollTop += d
    }
    anchor.current = null
    for (const el of ul.querySelectorAll(':scope > .tile')) {
      if (el.getBoundingClientRect().bottom > sTop + 1) {
        anchor.current = { id: el.id, y: y(el) }
        hold(el)
        return
      }
    }
    hold(null)
  })

  const setRef = useCallback((ul: HTMLDivElement | null) => void (ref.current = ul), [])
  const ulProps = {
    'data-count': on ? count : undefined,
    onFocus: on ? (e: FocusEvent) => setFocusId((e.target as HTMLElement).closest('[id^="row-"]')?.id.slice(4) ?? null) : undefined,
    onBlur: on ? () => setFocusId(null) : undefined,
  }
  return { on, setRef, slots, ulProps, observe }
}
