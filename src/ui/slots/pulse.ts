import type { Link } from '../../model/types'

/** Local month index since year 0, so months compare and subtract across years. */
const monthOf = (d: Date) => d.getFullYear() * 12 + d.getMonth()

/** Links added per month over the last `months` months ending at `now`'s month, oldest first. */
export function pulseBins(links: Link[], months: number, now: Date = new Date()): number[] {
  const bins = new Array<number>(months).fill(0)
  const first = monthOf(now) - months + 1
  for (const l of links) {
    const i = monthOf(new Date(l.added)) - first
    if (i >= 0 && i < months) bins[i]++
  }
  return bins
}

/** 'YYYY-MM' of the month `back` months before `now`. */
export function monthLabel(now: Date, back: number): string {
  const m = monthOf(now) - back
  return `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`
}
