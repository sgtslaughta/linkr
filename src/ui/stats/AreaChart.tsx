import { useId } from 'react'
import { monotonePath, niceTop, type Pt } from './curve'

const W = 300
const H = 100

interface Props {
  values: number[]
  /** Under the first and last points. */
  from: string
  to: string
  /** The accessible summary; the drawing itself is hidden from assistive tech. */
  label: string
  format(n: number): string
}

/**
 * Smooth area chart: monotone curve, accent line over an accent→transparent fill, endpoint dot,
 * three faint gridlines with mono ticks. Width-fluid: the SVG stretches, strokes don't (non-scaling),
 * and the dot and labels are HTML so they never distort.
 */
export function AreaChart({ values, from, to, label, format }: Props) {
  const fill = useId()
  const top = niceTop(Math.max(0, ...values))
  const n = values.length
  const pts: Pt[] = values.map((v, i) => [n > 1 ? (i / (n - 1)) * W : W, H - (v / top) * H])
  const line = monotonePath(pts)
  const end = pts.at(-1)
  const ticks = [top, top / 2, 0]
  return (
    <figure className="st-area" role="img" aria-label={label}>
      <div className="st-plot" aria-hidden>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" focusable="false">
          <defs>
            <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className="st-stop0" />
              <stop offset="1" className="st-stop1" />
            </linearGradient>
          </defs>
          {ticks.map((t) => <line key={t} className="st-grid" x1="0" x2={W} y1={H - (t / top) * H} y2={H - (t / top) * H} />)}
          {line && n > 1 && <path className="st-fill" d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#${fill})`} />}
          {line && <path className="st-case" d={line} />}
          {line && <path className="st-line" d={line} />}
        </svg>
        {end && <i className="st-dot" style={{ left: `${(end[0] / W) * 100}%`, top: `${(end[1] / H) * 100}%` }} />}
        <span className="st-ticks">
          {ticks.map((t) => <span key={t} style={{ top: `${(1 - t / top) * 100}%` }}>{format(t)}</span>)}
        </span>
      </div>
      <div className="st-xl" aria-hidden>
        <span>{from}</span>
        <span>{to}</span>
      </div>
    </figure>
  )
}
