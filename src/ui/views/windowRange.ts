/** Rows to render for a scrolled list of fixed-height rows: the viewport plus `overscan` either side. */
export function windowRange(count: number, rowH: number, scrollTop: number, viewportH: number, overscan = 8) {
  const start = Math.max(0, Math.floor(scrollTop / rowH) - overscan)
  const end = Math.min(count, Math.ceil((scrollTop + viewportH) / rowH) + overscan)
  return { start, end, padTop: start * rowH, padBottom: (count - end) * rowH }
}
