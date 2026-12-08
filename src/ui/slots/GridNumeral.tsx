import type { CSSProperties } from 'react'
import { formatCount } from '../../text/count'

/** 3×5 digit masks, row-major: '1' is a lit cell. */
export const DIGITS: Record<string, string> = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111',
}

/** A count drawn on the grid: each digit is 3×5 cells of --gn-cell (the theme's grid cell); the locale's group
    separator ("10,000") is a comma: one cell column, its foot and a cell below lit (P2-008). --i on each digit: its place, which staggers
    the 'stamp' title motion digit by digit. */
export function GridNumeral({ value }: { value: number }) {
  const s = formatCount(Math.max(0, Math.trunc(value)))
  return (
    <span className="gn" role="img" aria-label={s} data-digits={s.replace(/\D/g, '').length}>
      {[...s].map((d, i) => (
        <span className={d in DIGITS ? 'gn-d' : 'gn-d gn-sep'} key={i} style={{ '--i': i } as CSSProperties}>
          {d in DIGITS ? [...DIGITS[d]].map((c, j) => <i key={j} data-on={c === '1' || undefined} />) : [0, 1, 2, 3, 4, 5].map((j) => <i key={j} data-on={j >= 4 || undefined} />)}
        </span>
      ))}
    </span>
  )
}
