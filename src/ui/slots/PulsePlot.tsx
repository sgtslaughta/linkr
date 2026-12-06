import type { Link } from '../../model/types'
import { monthLabel, pulseBins } from './pulse'

const MONTHS = 12
const W = 272
const H = 64

/** Hairline bars, one per month (oldest on top), length ∝ links added that month. Colours come from tokens. */
export function PulsePlot({ links, title }: { links: Link[]; title: string }) {
  const now = new Date()
  const bins = pulseBins(links, MONTHS, now)
  const max = Math.max(1, ...bins)
  const label = (i: number) => monthLabel(now, MONTHS - 1 - i)
  const summary = bins.map((n, i) => `${label(i)} ${n}`).join(', ')
  const step = (H - 4) / MONTHS
  // crisp 1px hairlines: half-pixel y; a non-empty month is at least 1px long
  const d = bins.map((n, i) => (n ? `M0 ${Math.round(2 + i * step) + 0.5}h${Math.max(1, Math.round((n / max) * W))}` : '')).join('')
  const total = bins.reduce((a, b) => a + b, 0)
  return (
    <div className="plot">
      <span className="cap">Links added · {title}</span>
      <svg
        data-plot="pulse"
        role="img"
        aria-label={`Links added per month, last ${MONTHS} months: ${summary}`}
        viewBox={`0 0 ${W} ${H}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
      >
        <path d={d} />
        <path d={`M0 ${H - 0.5}h${W}`} />
      </svg>
      <p>
        {label(0)} to {label(MONTHS - 1)} · {total} added
      </p>
    </div>
  )
}
