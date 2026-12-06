/**
 * Geometry and keyboard moves for the glyph picker's windowed, sectioned grid.
 * Option indices: 0..h-1 are the text rows above the grid, then every section's glyphs in order.
 * Sizes are fixed (and applied inline by the picker), so layout needs no measuring.
 */
export const COLS = 8
export const CELL = 40
export const GAP = 2
export const PITCH = CELL + GAP
export const HEAD_ROW = 40
export const HEADING = 28
export const SEC_GAP = 8

export interface SectionLayout {
  label: string
  size: number
  /** Option index of the first glyph. */
  first: number
  /** y of the section block (heading + grid) in the scroll area. */
  top: number
  /** Height of its heading: 0 for the unlabeled search results. */
  heading: number
  rows: number
  height: number
}
export interface GridLayout { h: number; n: number; sections: SectionLayout[] }

export function gridLayout(h: number, sections: { label: string; size: number }[]): GridLayout {
  let first = h
  let top = h * HEAD_ROW
  const out = sections.map(({ label, size }) => {
    const heading = label ? HEADING : 0
    const rows = Math.ceil(size / COLS)
    const height = heading + (rows ? rows * PITCH - GAP : 0) + SEC_GAP
    const s = { label, size, first, top, heading, rows, height }
    first += size
    top += height
    return s
  })
  return { h, n: first, sections: out }
}

/** Section holding option `at`, -1 for the text rows. */
export const sectionOf = (L: GridLayout, at: number) => L.sections.findIndex((s) => at >= s.first && at < s.first + s.size)

const nonEmpty = (L: GridLayout, from: number, step: 1 | -1) => {
  for (let s = from; s >= 0 && s < L.sections.length; s += step) if (L.sections[s].size) return s
  return -1
}

function down(L: GridLayout, at: number): number {
  const si = sectionOf(L, at)
  if (si < 0) return at < L.h - 1 ? at + 1 : L.n > L.h ? L.h : at
  const s = L.sections[si]
  const i = at - s.first
  if (i + COLS - (i % COLS) < s.size) return s.first + Math.min(i + COLS, s.size - 1)
  const ni = nonEmpty(L, si + 1, 1)
  return ni < 0 ? at : L.sections[ni].first + Math.min(i % COLS, L.sections[ni].size - 1)
}

function up(L: GridLayout, at: number): number {
  const si = sectionOf(L, at)
  if (si < 0) return Math.max(at - 1, 0)
  const s = L.sections[si]
  const i = at - s.first
  if (i >= COLS) return at - COLS
  const pi = nonEmpty(L, si - 1, -1)
  if (pi < 0) return L.h ? L.h - 1 : at
  const p = L.sections[pi]
  return p.first + Math.min(Math.floor((p.size - 1) / COLS) * COLS + i, p.size - 1)
}

/** Where `key` moves the active option; undefined when it is not a move. `ctrl` jumps sections. */
export function navigate(L: GridLayout, at: number, key: string, ctrl = false): number | undefined {
  const last = Math.max(L.n - 1, 0)
  if (ctrl && (key === 'ArrowDown' || key === 'ArrowUp')) {
    const si = sectionOf(L, at)
    const to = key === 'ArrowDown' ? nonEmpty(L, si + 1, 1) : si > 0 ? nonEmpty(L, si - 1, -1) : -1
    return to < 0 ? at : L.sections[to].first
  }
  if (ctrl && (key === 'Home' || key === 'End')) return key === 'Home' ? 0 : last
  const times = (f: (L: GridLayout, a: number) => number, k: number) => {
    let a = at
    for (let j = 0; j < k; j++) a = f(L, a)
    return a
  }
  switch (key) {
    case 'ArrowDown': return down(L, at)
    case 'ArrowUp': return up(L, at)
    case 'ArrowRight': return Math.min(at + 1, last)
    case 'ArrowLeft': return Math.max(at - 1, 0)
    case 'PageDown': return times(down, 4)
    case 'PageUp': return times(up, 4)
  }
}

export interface Cell { index: number; section: number; row: number; col: number }

/** Glyph cells within [scrollTop, scrollTop + viewport] plus a few rows each side, and the active one. */
export function visibleCells(L: GridLayout, scrollTop: number, viewport: number, active: number, overscan = 3): Cell[] {
  const cells: Cell[] = []
  L.sections.forEach((s, si) => {
    const gridTop = s.top + s.heading
    const r0 = Math.max(0, Math.floor((scrollTop - gridTop) / PITCH) - overscan)
    const r1 = Math.min(s.rows - 1, Math.floor((scrollTop + viewport - gridTop) / PITCH) + overscan)
    for (let r = r0; r <= r1; r++)
      for (let c = 0; c < COLS && r * COLS + c < s.size; c++) cells.push({ index: s.first + r * COLS + c, section: si, row: r, col: c })
    const i = active - s.first
    if (i >= 0 && i < s.size && (Math.floor(i / COLS) < r0 || Math.floor(i / COLS) > r1))
      cells.push({ index: active, section: si, row: Math.floor(i / COLS), col: i % COLS })
  })
  return cells
}

/** Top of option `at` in the scroll area, and the sticky heading height that may cover it. */
export function optionTop(L: GridLayout, at: number): { top: number; covered: number } {
  const si = sectionOf(L, at)
  if (si < 0) return { top: at * HEAD_ROW, covered: 0 }
  const s = L.sections[si]
  return { top: s.top + s.heading + Math.floor((at - s.first) / COLS) * PITCH, covered: s.heading }
}
