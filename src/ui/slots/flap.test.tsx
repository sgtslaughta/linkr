import { render } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { FLIP_MS, FlapCount, MAX_MS, board, glyphs, passes } from './Flap'

describe('split-flap board', () => {
  test('a tile turns through the glyphs just before its target on a fixed drum, in its own case', () => {
    expect(glyphs('D')).toEqual(['', 'B', 'C', 'D'])
    expect(glyphs('e')).toEqual(['', 'c', 'd', 'e'])
    expect(glyphs('a')).toEqual(['', 'y', 'z', 'a']) // the drum wraps
    expect(glyphs('7')).toEqual(['', '5', '6', '7'])
    expect(glyphs('9', '8')).toEqual(['8', '9']) // starts where the drum already is
    expect(glyphs('9', '3')).toEqual(['3', '7', '8', '9'])
    expect(glyphs(' ')).toEqual([' ']) // blank: no flip
    expect(glyphs('-')).toEqual(['', '-']) // punctuation: one flip from blank
    expect(glyphs('x', 'x')).toEqual(['x']) // unchanged
  })
  test('no digits pass through a letter title', () => {
    expect(board('Reading list 2', null).tiles.filter((t) => /\D/.test(t.c)).flatMap((t) => t.g).join('')).not.toMatch(/\d/)
  })
  test('even duration: "Dev" sweeps left to right and lands by ~450-500ms; long titles by MAX_MS', () => {
    const dev = board('Dev', null)
    expect(dev.tiles.map((t) => t.d)).toEqual([0, 80, 160])
    expect(dev.tiles.every((t) => t.g.length - 1 >= 2)).toBe(true)
    expect(dev.end).toBeGreaterThanOrEqual(450)
    expect(dev.end).toBeLessThanOrEqual(500)
    for (const t of ['Reading list', 'A very long group title that goes on and on and on and on', 'x'.repeat(80)]) {
      const b = board(t, null)
      expect(b.end).toBeLessThanOrEqual(MAX_MS)
      expect(b.tiles.map((x) => x.d)).toEqual([...b.tiles.map((x) => x.d)].sort((p, q) => p - q))
    }
    expect(FLIP_MS).toBeGreaterThan(0)
  })
  test('passes: every number the count shows on its way', () => {
    expect(passes(board('9', '3'))).toEqual([3, 7, 8, 9])
    expect(Math.min(...passes(board('3', '10')))).toBeLessThan(2)
  })
  test('FlapCount: flips only when start, end and every pass are 2+; otherwise rises in', () => {
    const flips = (value: number, from: number | null) => {
      const { container, unmount } = render(<FlapCount value={value} from={from} />)
      const r = !!container.querySelector('.flap')
      expect(container.textContent).toBe(String(value)) // the real number, whole
      unmount()
      return r
    }
    expect(flips(9, 3)).toBe(true)
    expect(flips(15, 12)).toBe(true)
    expect(flips(3, 10)).toBe(false) // would show 0, 1
    expect(flips(1, 5)).toBe(false)
    expect(flips(5, 1)).toBe(false)
    expect(flips(5, null)).toBe(false) // first entry: from blank
  })
})
