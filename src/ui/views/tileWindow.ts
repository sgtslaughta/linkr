import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent } from 'react'
import { useDndContext } from '@dnd-kit/core'
import type { Id, Link } from '../../model/types'

/** The Cards view windows above this many links (like the table). */
export const WINDOW_ABOVE = 200
/** Rows rendered past the viewport, each side. */
const OVERSCAN = 2
/** Used until the grid is measured (and in jsdom, which lays nothing out). */
const GUESS_ROW = 120
const GUESS_VIEW = 800

interface Geo {
  cols: number
  /** row stride: track height + row gap */
  stride: number
  /** track height */
  rowH: number
  /** the first row's top inside the scroller */
  off: number
}

/** One thing to render: a link by index, or a spacer that stands in for `rows` unrendered rows. */
export type Slot = { i: number } | { spacer: number }

const px = (v: string) => (Number.parseFloat(v) || 0)

/** Rows `[a, b)` that overlap the viewport, padded by the overscan. */
export function rowRange(total: number, g: Pick<Geo, 'stride' | 'off'>, top: number, vh: number): [number, number] {
  const a = Math.min(total, Math.max(0, Math.floor((top - g.off) / g.stride) - OVERSCAN))
  const b = Math.min(total, Math.ceil((top + vh - g.off) / g.stride) + OVERSCAN)
  return [a, Math.max(a, b)]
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

/** The slots to render for those segments: link indexes, with a spacer for every run of rows left out. */
export function slotsOf(segs: [number, number][], cols: number, count: number, total: number): Slot[] {
  const out: Slot[] = []
  let at = 0
  for (const [from, to] of segs) {
    if (from > at) out.push({ spacer: from - at })
    for (let i = from * cols; i < Math.min(count, to * cols); i++) out.push({ i })
    at = to
  }
  if (total > at) out.push({ spacer: total - at })
  return out
}

/**
 * Windowing for the Cards grid. The grid keeps every row's height (a locked `grid-auto-rows`, measured
 * from the first rendered rows) and stands in for unrendered rows with spacers that span them, so the
 * scroll height never changes. The selected link, the focused card and the dragged card stay mounted.
 * `lockKey` changes whatever alters card height or column count without resizing the grid: it re-measures.
 */
export function useTileWindow(links: Link[], selectedId: Id | null, lockKey: string) {
  const ref = useRef<HTMLUListElement | null>(null)
  const on = links.length > WINDOW_ABOVE
  const [measured, setGeo] = useState<(Geo & { key: string }) | null>(null)
  const [win, setWin] = useState<[number, number]>([0, 0])
  const [focusId, setFocusId] = useState<Id | null>(null)
  const dragId = useDndContext().active?.id
  // a measurement is only good for the layout inputs it was taken under
  const geo = on && measured?.key === lockKey ? measured : null
  const count = links.length

  // an unlocked render shows the natural rows: measure them, then lock their height
  useLayoutEffect(() => {
    const ul = ref.current
    const sc = ul?.closest<HTMLElement>('.cards')
    if (!on || geo || !ul || !sc) return
    const measure = () => {
      const cs = getComputedStyle(ul)
      const cols = cs.gridTemplateColumns.split(' ').filter((t) => t && t !== 'none').length || 1
      const rowH = Math.max(0, ...cs.gridTemplateRows.split(' ').map(px)) || GUESS_ROW
      const off = ul.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop + px(cs.paddingTop)
      setGeo({ key: lockKey, cols, rowH, stride: rowH + px(cs.rowGap), off })
    }
    measure()
  }, [on, geo, lockKey])

  // follow the scroller: only a change of the rendered rows re-renders
  useLayoutEffect(() => {
    const sc = ref.current?.closest<HTMLElement>('.cards')
    if (!on || !sc || !geo) return
    const update = () => {
      const w = rowRange(Math.ceil(count / geo.cols), geo, sc.scrollTop, sc.clientHeight || GUESS_VIEW)
      setWin((p) => (p[0] === w[0] && p[1] === w[1] ? p : w))
    }
    update()
    sc.addEventListener('scroll', update, { passive: true })
    // a resize can change the columns and wrapped heights: measure again
    let width = sc.clientWidth
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => (sc.clientWidth !== width ? ((width = sc.clientWidth), setGeo(null)) : update()))
    ro?.observe(sc)
    return () => {
      sc.removeEventListener('scroll', update)
      ro?.disconnect()
    }
  }, [on, geo, count])

  const total = geo ? Math.ceil(links.length / geo.cols) : 0
  const slots = useMemo((): Slot[] | null => {
    if (!on) return null
    if (!geo) {
      // unmeasured: a guess at the first screen, no spacers
      const n = Math.min(links.length, Math.ceil(GUESS_VIEW / GUESS_ROW) * 3)
      return Array.from({ length: n }, (_, i) => ({ i }))
    }
    const at = (id: Id | null | undefined) => (id == null ? -1 : links.findIndex((l) => l.id === id))
    const keep = [at(selectedId), at(focusId), at(dragId as Id | undefined)].filter((i) => i >= 0).map((i) => Math.floor(i / geo.cols))
    return slotsOf(segments(win, keep, total), geo.cols, links.length, total)
  }, [on, geo, win, links, selectedId, focusId, dragId, total])

  const setRef = useCallback((ul: HTMLUListElement | null) => void (ref.current = ul), [])
  const ulProps = on
    ? {
        'data-count': links.length,
        style: geo ? ({ gridAutoRows: `${geo.rowH}px` } as CSSProperties) : undefined,
        onFocus: (e: FocusEvent) => setFocusId((e.target as HTMLElement).closest('li[id^="row-"]')?.id.slice(4) ?? null),
        onBlur: () => setFocusId(null),
      }
    : {}
  return { ref, setRef, slots, ulProps }
}
