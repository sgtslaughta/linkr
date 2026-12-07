import { useCallback, useLayoutEffect, useMemo, useRef, useState, type FocusEvent } from 'react'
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

const NONE: ReadonlyMap<number, number> = new Map()
const px = (v: string) => (Number.parseFloat(v) || 0)

/** Rows `[a, b)` that overlap the viewport, padded by the overscan (fixed row height `stride`). */
export function rowRange(total: number, g: { stride: number; off: number }, top: number, vh: number): [number, number] {
  const a = Math.min(total, Math.max(0, Math.floor((top - g.off) / g.stride) - OVERSCAN))
  const b = Math.min(total, Math.ceil((top + vh - g.off) / g.stride) + OVERSCAN)
  return [a, Math.max(a, b)]
}

/** Tops of every row (and the end) from measured row heights; an unmeasured row counts as `est`. */
export function rowTops(total: number, sizes: ReadonlyMap<number, number>, est: number, gap: number): Float64Array {
  const t = new Float64Array(total + 1)
  for (let r = 0; r < total; r++) t[r + 1] = t[r] + (sizes.get(r) ?? est) + gap
  return t
}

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
  const [cache, setCache] = useState<{ key: string; map: ReadonlyMap<number, number> }>({ key: '', map: NONE })
  const [focusId, setFocusId] = useState<Id | null>(null)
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
    return sizes.size ? Math.round(sum / sizes.size / 8) * 8 : GUESS_ROW // rounded: a new row seldom moves the estimate
  }, [sizes])
  const tops = useMemo(() => (geo && !fixed ? rowTops(total, sizes, est, geo.gap) : null), [geo, fixed, total, sizes, est])
  const slots = useMemo((): Slot[] | null => {
    if (!on) return null
    const at = (id: Id | null | undefined) => (id == null ? -1 : links.findIndex((l) => l.id === id))
    const kept = [at(selectedId), at(focusId), at(dragId as Id | undefined)].filter((i) => i >= 0)
    if (!geo) {
      // unmeasured: a guess at the first screen, no spacers
      const n = Math.min(count, Math.ceil(GUESS_VIEW / GUESS_ROW) * 3)
      return [...new Set([...Array.from({ length: n }, (_, i) => i), ...kept])].sort((x, y) => x - y).map((i) => ({ i }))
    }
    const keep = kept.map((i) => Math.floor(i / geo.cols))
    if (tops) {
      const w = pxRange(tops, view.top - geo.off, view.top - geo.off + view.vh)
      return slotsOf(segments(w, keep, total), geo.cols, count, total, (a, b) => Math.max(0, tops[b] - tops[a] - geo.gap))
    }
    return slotsOf(segments(win, keep, total), geo.cols, count, total)
  }, [on, geo, tops, view, win, links, count, selectedId, focusId, dragId, total])

  // measure the mounted rows: a card is as tall as its row (cards stretch)
  useLayoutEffect(() => {
    const ul = ref.current
    if (!on || !ul || !geo || fixed || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((es) => {
      const seen = new Map<number, number>()
      for (const e of es) {
        const pos = Number((e.target as HTMLElement).getAttribute('aria-rowindex'))
        const h = Math.ceil(e.borderBoxSize?.[0]?.blockSize ?? (e.target as HTMLElement).offsetHeight)
        if (pos > 0 && h > 0) seen.set(Math.floor((pos - 1) / geo.cols), h)
      }
      setCache((p) => {
        const was = p.key === key ? p.map : NONE
        let next: Map<number, number> | null = null
        for (const [r, h] of seen) if (was.get(r) !== h) (next ??= new Map(was)).set(r, h)
        return next ? { key, map: next } : p
      })
    })
    for (const li of ul.querySelectorAll('.tile')) ro.observe(li)
    return () => ro.disconnect()
  }, [on, geo, fixed, slots, key])

  const setRef = useCallback((ul: HTMLDivElement | null) => void (ref.current = ul), [])
  const ulProps = {
    'data-count': on ? count : undefined,
    onFocus: on ? (e: FocusEvent) => setFocusId((e.target as HTMLElement).closest('[id^="row-"]')?.id.slice(4) ?? null) : undefined,
    onBlur: on ? () => setFocusId(null) : undefined,
  }
  return { on, setRef, slots, ulProps }
}
