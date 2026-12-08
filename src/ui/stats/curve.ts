export type Pt = [x: number, y: number]

/** Top of a y axis: two even, round, whole-number steps that reach `max`. */
export function niceTop(max: number): number {
  const half = Math.max(1, max / 2)
  const k = 10 ** Math.floor(Math.log10(half))
  return [1, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * k).find((s) => s >= half && Number.isInteger(s))! * 2
}

const r = (n: number) => Math.round(n * 100) / 100
const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0)

/**
 * SVG path through `pts` (x ascending) as a monotone cubic (Fritsch–Carlson, as d3's curveMonotoneX):
 * each segment stays between its two end values, so the curve never overshoots the data, never dips
 * past a baseline the data sits on, and rising data never wiggles.
 */
export function monotonePath(pts: Pt[]): string {
  if (!pts.length) return ''
  const n = pts.length
  let d = `M${r(pts[0][0])},${r(pts[0][1])}`
  if (n === 1) return d
  const h = pts.slice(1).map((p, i) => p[0] - pts[i][0])
  const s = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (h[i] || 1))
  // interior tangents: zero at a turn, else no steeper than either neighbouring slope
  const t = pts.map((_, i) => {
    if (i === 0 || i === n - 1) return NaN
    const p = (s[i - 1] * h[i] + s[i] * h[i - 1]) / (h[i - 1] + h[i])
    return (sign(s[i - 1]) + sign(s[i])) * Math.min(Math.abs(s[i - 1]), Math.abs(s[i]), 0.5 * Math.abs(p)) || 0
  })
  // ends: one-sided, also capped by the first/last slope
  const end = (tn: number, sl: number) => (sign(sl) * sign(tn) <= 0 ? 0 : Math.abs(tn) > Math.abs(sl) ? sl : tn)
  t[0] = n === 2 ? s[0] : end((3 * s[0] - t[1]) / 2, s[0])
  t[n - 1] = n === 2 ? s[0] : end((3 * s[n - 2] - t[n - 2]) / 2, s[n - 2])
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    const dx = (x1 - x0) / 3
    d += `C${r(x0 + dx)},${r(y0 + t[i] * dx)} ${r(x1 - dx)},${r(y1 - t[i + 1] * dx)} ${r(x1)},${r(y1)}`
  }
  return d
}
