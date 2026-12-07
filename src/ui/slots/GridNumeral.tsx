import type { CSSProperties } from 'react'

/** 3×5 digit masks, row-major: '1' is a lit cell. */
export const DIGITS: Record<string, string> = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111',
}

/** A count drawn on the grid: each digit is 3×5 cells of --gn-cell (the theme's grid cell).
    --cols: its width in cells (3 a digit, 1 between), the steps of the 'stamp' title motion; data-tm: it moves. */
export function GridNumeral({ value, moved = false }: { value: number; moved?: boolean }) {
  const s = String(Math.max(0, Math.trunc(value)))
  return (
    <span className="gn" role="img" aria-label={s} data-tm={moved || undefined} style={{ '--cols': s.length * 4 - 1 } as CSSProperties}>
      {[...s].map((d, i) => (
        <span className="gn-d" key={i}>
          {[...DIGITS[d]].map((c, j) => <i key={j} data-on={c === '1' || undefined} />)}
        </span>
      ))}
    </span>
  )
}
