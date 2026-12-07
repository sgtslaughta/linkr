import { useState, useSyncExternalStore, type CSSProperties } from 'react'
import type { ThemeSlots } from '../../theme/types'
import { useSlots } from '../../theme/useTheme'
import { SEARCH_TITLE } from '../useSearchView'

/* Title entry motion (slots.titleMotion). The motions are CSS in each theme's file, under
   [data-title-motion] .tm-play; this file only shapes the markup and decides when they replay.
   Replay = remount: the title and count are keyed by motionKey, so a CSS entry animation runs on mount (first entry
   after load) and on a group change, never on a re-render, a link edit or a count change. Text content stays the
   final value. The count enters with the title on every play; its digits move from the previous group's count on a
   switch (from blank on first entry), and only where they differ. */

const RM = '(prefers-reduced-motion: reduce)'
const subscribe = (f: () => void) => {
  const m = window.matchMedia?.(RM)
  m?.addEventListener?.('change', f)
  return () => m?.removeEventListener?.('change', f)
}
const reduced = () => !!window.matchMedia?.(RM).matches
const now = () => Date.now()

/** A switch this soon after the previous switch lands still: clicking through groups never replays a sequence.
    Measured between group changes only (the time is taken when the key changes, not on mount or any re-render). */
export const RAPID_MS = 600

interface Switch { key: string; at: number; play: boolean; from: number | null; count: number }

export interface TitleMotion {
  motion: ThemeSlots['titleMotion']
  /** false: final state at once (no motion, reduced motion, or a rapid switch) */
  play: boolean
  /** the count to move from: the previous group's count on a switch; null on first entry (from blank) or not playing */
  from: number | null
}

/** The theme's title motion for the list shown under `key`, whose count is `count`. */
export function useTitleMotion(key: string, count: number): TitleMotion {
  const motion = useSlots().titleMotion ?? 'none'
  const still = useSyncExternalStore(subscribe, reduced, () => true)
  const [s, set] = useState<Switch>(() => ({ key, at: -Infinity, play: true, from: null, count }))
  let cur = s
  if (key !== s.key) {
    const t = now()
    cur = { key, at: t, play: t - s.at >= RAPID_MS, from: s.count, count }
    set(cur)
  } else if (count !== s.count) set((p) => ({ ...p, count }))
  const play = motion !== 'none' && !still && cur.play
  return { motion, play, from: play ? cur.from : null }
}

/** Changes with the group, search mode or smart collection shown: not with a rename, a query edit or a count. */
export const motionKey = (groupId: string | null, title: string): string =>
  groupId ?? (title.startsWith(SEARCH_TITLE) ? 'search' : `list:${title}`)

const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
export const graphemes = (s: string): string[] => (segmenter ? [...segmenter.segment(s)].map((g) => g.segment) : [...s])
export const charCount = (s: string): number => graphemes(s).length

/** 'type': one span per character (--i: its index from `from`), the last one carrying the caret. */
export function Typed({ text, from = 0, end = false }: { text: string; from?: number; end?: boolean }) {
  const cs = graphemes(text)
  return cs.map((c, i) => (
    <span key={i} className={end && i === cs.length - 1 ? 'ty ty-end' : 'ty'} style={{ '--i': from + i } as CSSProperties}>{c}</span>
  ))
}

const digits = (n: number) => String(Math.max(0, Math.trunc(n)))
const run = (a: number, b: number) => Array.from({ length: Math.max(0, b - a) }, (_, k) => a + k).join('\n')

/** 'rise': each digit a strip (0-9 around it, drawn by CSS from data-p / data-q) that rolls from the previous
    count's digit in its place; a digit with no previous one (or from = null: first entry) rolls up from blank, an
    unchanged one stays. Pass from = value to keep it still. Cells key by place value. Text content stays the value. */
export function Odometer({ value, from }: { value: number; from: number | null }) {
  const s = digits(value)
  const p = from === null ? ' '.repeat(s.length) : digits(from).padStart(s.length, ' ').slice(-s.length)
  return [...s].map((d, i) => {
    const was = p[i] === ' ' ? -1 : +p[i]
    const roll = was !== +d
    return (
      <span key={s.length - i} className="od">
        <span className={roll ? 'od-s od-roll' : 'od-s'} data-p={run(0, +d)} data-q={run(+d + 1, 10)} style={roll ? ({ '--i': i, '--n': +d - was } as CSSProperties) : undefined}>{d}</span>
      </span>
    )
  })
}

/** 'type': the count ticks from the previous one over the real number (CSS counter on an @property), visual only.
    Only below 1000 on both ends (a CSS counter has no grouping, and the tick must read like the final text), and only
    when the word after it ('links') fits every value the tick passes: both ends 2 or more, so no "1 links" / "6 link". */
export function Ticker({ value, from }: { value: number; from: number | null }) {
  const tick = from !== null && from !== value && from >= 2 && value >= 2 && from < 1000 && value < 1000
  return (
    <span className="tm-tick" data-tm={tick || undefined} style={{ '--to': value, ...(tick && { '--from': from }) } as CSSProperties}>
      <span className="tm-n">{value.toLocaleString()}</span>
    </span>
  )
}
