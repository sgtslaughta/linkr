import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent } from 'react'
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
 * Windowing for the Cards grid. Every row has the height of a hidden probe card holding the most each
 * field can take (see LinkTiles), so no card is ever cut; it is locked as `grid-auto-rows`. Unrendered rows
 * are spacers that span them, so the scroll height never changes. The selected link, the focused card and the
 * dragged card stay mounted, also while the grid is measured again. `lockKey` changes whatever alters card
 * height or column count (layout, fields, fonts); a resize measures again too.
 */
export function useTileWindow(links: Link[], selectedId: Id | null, lockKey: string) {
  const ref = useRef<HTMLUListElement | null>(null)
  const probe = useRef<HTMLUListElement | null>(null)
  const on = links.length > WINDOW_ABOVE
  const [geo, setGeo] = useState<Geo | null>(null)
  const [win, setWin] = useState<[number, number]>([0, 0])
  const [focusId, setFocusId] = useState<Id | null>(null)
  const [fonts, setFonts] = useState(false)
  const dragId = useDndContext().active?.id
  const count = links.length

  // web fonts change line heights: measure once they are in
  useEffect(() => void document.fonts?.ready.then(() => setFonts(true)), [])

  const measure = useCallback(() => {
    const ul = ref.current
    const pr = probe.current
    const sc = ul?.closest<HTMLElement>('.cards')
    if (!ul || !pr || !sc) return
    pr.style.width = `${ul.getBoundingClientRect().width}px` // the probe lays out as wide as the grid
    const cs = getComputedStyle(ul)
    const cols = cs.gridTemplateColumns.split(' ').filter((t) => t && t !== 'none').length || 1
    const rowH = Math.ceil(Math.max(0, ...getComputedStyle(pr).gridTemplateRows.split(' ').map(px))) || GUESS_ROW
    const off = ul.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop + px(cs.paddingTop)
    const next = { cols, rowH, stride: rowH + px(cs.rowGap), off }
    setGeo((g) => (g && g.cols === next.cols && g.rowH === next.rowH && g.stride === next.stride && g.off === next.off ? g : next))
  }, [])

  useLayoutEffect(() => {
    if (on) measure()
  }, [on, measure, lockKey, fonts])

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
    // a resize can change the columns and wrapped heights: measure again (the old rows stay up meanwhile)
    let width = sc.clientWidth
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => (sc.clientWidth !== width ? ((width = sc.clientWidth), measure()) : update()))
    ro?.observe(sc)
    return () => {
      sc.removeEventListener('scroll', update)
      ro?.disconnect()
    }
  }, [on, geo, count, measure])

  const total = geo ? Math.ceil(links.length / geo.cols) : 0
  const slots = useMemo((): Slot[] | null => {
    if (!on) return null
    const at = (id: Id | null | undefined) => (id == null ? -1 : links.findIndex((l) => l.id === id))
    const kept = [at(selectedId), at(focusId), at(dragId as Id | undefined)].filter((i) => i >= 0)
    if (!geo) {
      // unmeasured: a guess at the first screen, no spacers
      const n = Math.min(links.length, Math.ceil(GUESS_VIEW / GUESS_ROW) * 3)
      return [...new Set([...Array.from({ length: n }, (_, i) => i), ...kept])].sort((x, y) => x - y).map((i) => ({ i }))
    }
    return slotsOf(segments(win, kept.map((i) => Math.floor(i / geo.cols)), total), geo.cols, links.length, total)
  }, [on, geo, win, links, selectedId, focusId, dragId, total])

  const setRef = useCallback((ul: HTMLUListElement | null) => void (ref.current = ul), [])
  const setProbe = useCallback((ul: HTMLUListElement | null) => void (probe.current = ul), [])
  const ulProps = on
    ? {
        'data-count': links.length,
        style: geo ? ({ gridAutoRows: `${geo.rowH}px` } as CSSProperties) : undefined,
        onFocus: (e: FocusEvent) => setFocusId((e.target as HTMLElement).closest('li[id^="row-"]')?.id.slice(4) ?? null),
        onBlur: () => setFocusId(null),
      }
    : {}
  return { on, setRef, setProbe, slots, ulProps }
}
