/**
 * Up/Down in row-major card grids laid out one after another (one grid, or one per lens bucket):
 * `sizes[b]` cards in grid b, `cols[b]` columns on screen. Moves to the same column in the next or
 * previous row, crossing into the neighbouring grid at its edge; a short row takes its last card.
 * Stays put past the ends; nothing selected (i < 0) goes to the first card.
 */
export function gridStep(sizes: number[], cols: number[], i: number, dir: 1 | -1): number {
  const n = sizes.reduce((a, b) => a + b, 0)
  if (!n) return -1
  if (i < 0 || i >= n) return 0
  let b = 0
  let start = 0
  while (i >= start + sizes[b]) start += sizes[b++]
  const c = Math.max(1, cols[b] ?? 1)
  const k = i - start
  const col = k % c
  const row = Math.floor(k / c)
  if (dir > 0) {
    if (row < Math.floor((sizes[b] - 1) / c)) return start + Math.min(k + c, sizes[b] - 1)
    for (let nb = b + 1, ns = start + sizes[b]; nb < sizes.length; ns += sizes[nb++]) {
      if (sizes[nb]) return ns + Math.min(col, sizes[nb] - 1)
    }
    return i
  }
  if (row > 0) return i - c
  for (let pb = b - 1, ps = start; pb >= 0; pb--) {
    ps -= sizes[pb]
    if (!sizes[pb]) continue
    const pc = Math.max(1, cols[pb] ?? 1)
    return ps + Math.min(Math.floor((sizes[pb] - 1) / pc) * pc + col, sizes[pb] - 1)
  }
  return i
}

/** Column counts per grid, measured once and kept until the grid resizes or its layout inputs change. */
const measured = new WeakMap<Element, { key: string; n: number; ro?: ResizeObserver }>()

/** Stop watching a grid (on unmount); the next columnsOf measures it afresh. */
export function forgetColumns(ul: Element) {
  measured.get(ul)?.ro?.disconnect()
  measured.delete(ul)
}

/** Inputs that change the columns without resizing the grid: density, inline columns, theme, tokens. */
const layoutKey = (ul: HTMLElement) =>
  `${ul.dataset.density}|${ul.getAttribute('style') ?? ''}|${document.documentElement.dataset.theme}|${document.documentElement.getAttribute('style') ?? ''}`

/** How many columns a card grid shows on screen (1 when it has no laid-out columns, as in jsdom). */
export function columnsOf(ul: HTMLElement): number {
  const key = layoutKey(ul)
  const hit = measured.get(ul)
  if (hit && hit.key === key) return hit.n
  const n = getComputedStyle(ul).gridTemplateColumns.split(' ').filter((t) => t && t !== 'none').length || 1
  let ro = hit?.ro
  if (!ro && typeof ResizeObserver !== 'undefined') {
    // a resize only marks it stale (the observer stays: one per grid)
    ro = new ResizeObserver(() => {
      const m = measured.get(ul)
      if (m) m.key = ''
    })
    ro.observe(ul)
  }
  measured.set(ul, { key, n, ro })
  return n
}

/** The card grids of a cards grid (itself, or one per lens bucket): their sizes and column counts. A windowed grid has all its links in `aria-rowcount`, not just the mounted ones. */
export function gridsOf(list: HTMLElement): { sizes: number[]; cols: number[] } {
  const uls = list.matches('.tiles') ? [list] : [...list.querySelectorAll<HTMLElement>('.tiles')]
  return { sizes: uls.map((u) => Number(u.getAttribute('aria-rowcount')) || u.childElementCount), cols: uls.map(columnsOf) }
}
