import { useSyncExternalStore, type CSSProperties } from 'react'
import type { ThemeSlots } from '../../theme/types'
import { useSlots } from '../../theme/useTheme'
import { SEARCH_TITLE } from '../useSearchView'

/* Title entry motion (slots.titleMotion). The motions are CSS in each theme's file, under
   [data-title-motion] .tm-play; this file only shapes the markup and decides when they replay.
   Replay = remount: the title and count are keyed by motionKey, so a CSS entry animation runs on mount and on a
   group change, never on a re-render, a link edit or a count change. Text content stays the final value. */

const RM = '(prefers-reduced-motion: reduce)'
const subscribe = (f: () => void) => {
  const m = window.matchMedia?.(RM)
  m?.addEventListener?.('change', f)
  return () => m?.removeEventListener?.('change', f)
}
const reduced = () => !!window.matchMedia?.(RM).matches

/** The theme's title motion, and whether it plays (false under reduced motion: final state at once). */
export function useTitleMotion(): { motion: ThemeSlots['titleMotion']; play: boolean } {
  const motion = useSlots().titleMotion ?? 'none'
  const still = useSyncExternalStore(subscribe, reduced, () => true)
  return { motion, play: motion !== 'none' && !still }
}

/** Changes with the group, search mode or smart collection shown: not with a rename, a query edit or a count. */
export const motionKey = (groupId: string | null, title: string): string =>
  groupId ?? (title.startsWith(SEARCH_TITLE) ? 'search' : `list:${title}`)

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
const graphemes = (s: string): string[] => (segmenter ? [...segmenter.segment(s)].map((g) => g.segment) : [...s])
export const charCount = (s: string): number => graphemes(s).length

/** 'type': one span per character (--i: its index from `from`), the last one carrying the caret. */
export function Typed({ text, from = 0, end = false }: { text: string; from?: number; end?: boolean }) {
  const cs = graphemes(text)
  return cs.map((c, i) => (
    <span key={i} className={end && i === cs.length - 1 ? 'ty ty-end' : 'ty'} style={{ '--i': from + i } as CSSProperties}>{c}</span>
  ))
}

/** 'rise': each digit a strip rolling up to its value. Cells key by place value, so a new leading digit rolls in alone. */
export function Odometer({ value }: { value: number }) {
  const s = String(Math.max(0, Math.trunc(value)))
  return [...s].map((d, i) => (
    <span key={s.length - i} className="od" style={{ '--i': i, '--n': +d + 1 } as CSSProperties}>
      {/* the digits below this one, drawn above it by CSS (attr()): text content stays the value */}
      <span className="od-s" data-p={Array.from({ length: +d }, (_, k) => k).join('\n')}>{d}</span>
    </span>
  ))
}

/** 'type': the count ticks up from 0 over the real number (CSS counter on an @property), visual only. */
export function Ticker({ value }: { value: number }) {
  return (
    <span className="tm-tick" style={{ '--to': value } as CSSProperties}>
      <span className="tm-n">{value.toLocaleString()}</span>
    </span>
  )
}
