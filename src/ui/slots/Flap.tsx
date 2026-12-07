import type { CSSProperties } from 'react'
import { graphemes } from './TitleMotion'

/* 'flap' title motion (slots.titleMotion; CSS in catalog-number.css): a split-flap board over the real text.
   The real text stays in the DOM, laid out as usual, and is the accessible name from the first frame; it is only
   hidden (opacity) while an aria-hidden overlay of tiles, drawn from pseudo-element content (no text nodes), flips
   each character through 1-3 glyphs to its final one, left to right. The overlay is absolute: no layout shift. */

/** one flip, ms: the top half folds down in the first half, the bottom half of the next glyph drops in the second */
export const FLIP_MS = 110
/** the count starts this long after the title (--tm-stagger in titleMotion.css) */
export const COUNT_DELAY_MS = 80
/** stagger between tiles, ms, capped so a long title still lands within ~600ms */
const STAGGER_MS = 25
const STAGGER_SPAN_MS = 240
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const NUMS = '0123456789'

interface Tile { i: number; c: string; d: number; g: string[] }

/** The glyphs a tile shows, start to final: `from` (blank by default), then 0-2 others, then `c`. Stable per
    character and place, so a replay looks the same. Blank or unchanged characters don't flip. */
function glyphs(c: string, i: number, from: string): string[] {
  if (c === from || !c.trim()) return [c]
  const code = c.codePointAt(0) ?? 0
  const k = 1 + ((code + i) % 3)
  const pool = /\d/.test(c) ? NUMS : LETTERS
  const mid = Array.from({ length: k - 1 }, (_, j) => pool[(code * 7 + i * 3 + j * 11) % pool.length])
  return [from, ...mid, c]
}

/** Tiles and the time the last lands (ms). `prev`: the previous text, aligned right (counts), or null: from blank. */
export function board(text: string, prev: string | null, delay = 0): { tiles: Tile[]; end: number } {
  const cs = graphemes(text)
  const ps = prev === null ? cs.map(() => '') : graphemes(prev.padStart(cs.length, ' ').slice(-cs.length)).map((p) => p.trim())
  const st = Math.min(STAGGER_MS, STAGGER_SPAN_MS / Math.max(1, cs.length - 1))
  const tiles = cs.map((c, i) => ({ i, c, d: Math.round(delay + i * st), g: glyphs(c, i, ps[i] ?? '') }))
  const end = Math.max(delay, ...tiles.map((t) => t.d + (t.g.length - 1) * FLIP_MS))
  return { tiles, end }
}

/** runs of tiles split after each blank: a word and the space after it */
const words = (tiles: Tile[]): Tile[][] =>
  tiles.reduce<Tile[][]>((ws, t, i) => (i === 0 || !tiles[i - 1].c.trim() ? ws.push([t]) : ws[ws.length - 1].push(t), ws), [])

const ms = (n: number) => `${Math.round(n)}ms`

/** Leaf j of a tile: when its top and bottom halves show (start, length), per the split-flap order. */
function leaf(t: Tile, j: number, end: number): CSSProperties {
  const k = t.g.length - 1
  const ta = j === 0 ? 0 : t.d + (j - 1) * FLIP_MS
  const te = j < k ? t.d + j * FLIP_MS + FLIP_MS / 2 : end
  const ba = j === 0 ? 0 : t.d + (j - 1) * FLIP_MS + FLIP_MS / 2
  const be = j < k ? t.d + (j + 1) * FLIP_MS : end
  return { '--j': j, '--ta': ms(ta), '--tw': ms(te - ta), '--ba': ms(ba), '--bw': ms(be - ba) } as CSSProperties
}

/** The real text plus its flap overlay. `prev`: see board(); `delay`: ms before the first tile flips. */
export function FlapText({ text, prev = null, delay = 0 }: { text: string; prev?: string | null; delay?: number }) {
  const { tiles, end } = board(text, prev, delay)
  const T = { '--T': ms(end) } as CSSProperties
  return (
    <>
      <span className="flap-txt" style={T}>{text}</span>
      <span className="flap" aria-hidden style={T}>
        {words(tiles).map((w, i) => (
          // a word's tiles stay on one line, so the overlay wraps where the title does
          <span key={i} className="flap-w">
            {w.map((t) => (
              <span key={t.i} className="flap-t" data-c={t.c}>
                {t.g.length > 1 && t.g.map((g, j) => <span key={j} className={j === t.g.length - 1 ? 'flap-l flap-last' : 'flap-l'} data-g={g} style={leaf(t, j, end)} />)}
              </span>
            ))}
          </span>
        ))}
      </span>
    </>
  )
}
