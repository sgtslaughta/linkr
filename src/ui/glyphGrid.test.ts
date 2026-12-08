import { expect, test } from 'vitest'
import { gridLayout, navigate, sectionOf, visibleCells } from './glyphGrid'

// 1 head row, then sections of 10 and 3 glyphs in 8 columns:
// head: 0 | s0: 1..8 / 9 10 | s1: 11 12 13
const L = gridLayout(1, [{ label: 'A', size: 10 }, { label: 'B', size: 3 }])

test('arrows flow across sections, keeping the column where it can', () => {
  expect(navigate(L, 0, 'ArrowDown')).toBe(1)
  expect(navigate(L, 2, 'ArrowDown')).toBe(10) // col 1 -> row 2 col 1
  expect(navigate(L, 4, 'ArrowDown')).toBe(10) // col 3 clamps to the row's end
  expect(navigate(L, 10, 'ArrowDown')).toBe(12) // into B, col 1
  expect(navigate(L, 12, 'ArrowUp')).toBe(10)
  expect(navigate(L, 13, 'ArrowUp')).toBe(10) // B col 2 -> A last row clamps to its end
  expect(navigate(L, 3, 'ArrowUp')).toBe(0) // first row -> head
  expect(navigate(L, 10, 'ArrowRight')).toBe(11)
  expect(navigate(L, 11, 'ArrowLeft')).toBe(10)
  expect(navigate(L, 13, 'ArrowRight')).toBe(13)
  expect(navigate(L, 1, 'PageDown')).toBe(11)
  expect(navigate(L, 13, 'PageUp')).toBe(0)
})

test('Ctrl+arrows jump between sections', () => {
  expect(navigate(L, 0, 'ArrowDown', true)).toBe(1)
  expect(navigate(L, 5, 'ArrowDown', true)).toBe(11)
  expect(navigate(L, 12, 'ArrowUp', true)).toBe(1)
  expect(navigate(L, 13, 'ArrowDown', true)).toBe(13)
  expect(sectionOf(L, 12)).toBe(1)
  expect(sectionOf(L, 0)).toBe(-1)
})

test('only the rows in view (plus the active one) are rendered', () => {
  const big = gridLayout(2, [{ label: 'A', size: 1600 }, { label: 'B', size: 3000 }])
  const cells = visibleCells(big, 0, 360, 2)
  expect(cells.length).toBeLessThan(200)
  expect(cells.map((c) => c.index)).toContain(2)
  // far away active cell is kept, so aria-activedescendant always resolves
  expect(visibleCells(big, 0, 360, 4000).map((c) => c.index)).toContain(4000)
  // B's heading row sits after all of A's rows
  expect(big.sections[1].top).toBeGreaterThan(big.sections[0].top + 199 * 42)
})
