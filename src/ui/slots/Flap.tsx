import type { CSSProperties } from 'react'
import { graphemes } from './TitleMotion'

/* 'flap' title motion (slots.titleMotion; CSS in catalog-number.css): a split-flap board over the real text.
   The real text stays in the DOM, laid out as usual, and is the accessible name from the first frame; it is only
   hidden (opacity) while an aria-hidden overlay of tiles, drawn from pseudo-element content (no text nodes), flips
   each character through the glyphs just before it on a fixed drum, left to right. When the board lands the text
   shows again under it and the board fades off (FADE_MS). The overlay is absolute: no layout shift. */

/** one flip, ms: the top half folds down in the first half, the bottom half of the next glyph drops in the second */
export const FLIP_MS = 110
/** the board fades off over the landed text */
export const FADE_MS = 100
/** the count starts this long after the title (--tm-stagger in titleMotion.css) */
export const COUNT_DELAY_MS = 80
/** stagger between tiles: 240ms spread over the title, kept within 25-80ms, then squeezed to land by MAX_MS (delay
    included), so landing plus the fade stays within the 600ms title-motion budget (T3, P3-039) */
const SPREAD_MS = 240
const STAGGER = [25, 80] as const
export const MAX_MS = 500
/** the drums, in board order: a tile only ever shows glyphs of its target's own drum */
const DRUMS = ['ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz', '0123456789']
/** glyphs a changed letter or digit passes through just before landing */
const RUN = 2

interface Tile { i: number; c: string; d: number; g: string[] }

/** The glyphs a tile shows, start to final: `from` (blank by default), then the RUN glyphs just before `c` on its
    drum (cut where the drum passes `from`), then `c`. Blank or unchanged: no flip; any other character (punctuation,
    accents, symbols): one flip from blank. */
export function glyphs(c: string, from = ''): string[] {
  if (c === from || !c.trim()) return [c]
  const drum = DRUMS.find((d) => d.includes(c))
  if (!drum) return [from, c]
  const at = drum.indexOf(c)
  const before = Array.from({ length: RUN }, (_, j) => drum[(at - RUN + j + drum.length) % drum.length])
  const cut = from ? before.lastIndexOf(from) : -1
  return [from, ...before.slice(cut + 1), c]
}

/** Tiles and the time the last lands (ms). `prev`: the previous text, aligned right (counts), or null: from blank. */
export function board(text: string, prev: string | null, delay = 0): { tiles: Tile[]; end: number } {
  const cs = graphemes(text)
  const ps = prev === null ? cs.map(() => '') : graphemes(prev.padStart(cs.length, ' ').slice(-cs.length)).map((p) => p.trim())
  const gs = cs.map((c, i) => glyphs(c, ps[i] ?? ''))
  const flips = Math.max(0, ...gs.map((g) => g.length - 1))
  const gaps = Math.max(1, cs.length - 1)
  const st = Math.max(0, Math.min(Math.max(SPREAD_MS / gaps, STAGGER[0]), STAGGER[1], (MAX_MS - delay - flips * FLIP_MS) / gaps))
  const tiles = cs.map((c, i) => ({ i, c, d: Math.round(delay + i * st), g: gs[i] }))
  const end = Math.max(delay, ...tiles.map((t) => t.d + (t.g.length - 1) * FLIP_MS))
  return { tiles, end }
}

/** Every number the board shows on its way (a glyph per tile at each landing): for the count, whose word after it
    ('link' / 'links') is already final, so it may only flip when every one of them takes that same word. */
export function passes(b: { tiles: Tile[] }): number[] {
  const times = [...new Set([0, ...b.tiles.flatMap((t) => t.g.map((_, j) => t.d + j * FLIP_MS))])].sort((x, y) => x - y)
  const at = (t: Tile, ms: number) => t.g[Math.max(0, Math.min(t.g.length - 1, Math.floor((ms - t.d) / FLIP_MS)))]
  return times.map((ms) => Number(b.tiles.map((t) => at(t, ms)).join('').replace(/\D/g, '') || NaN))
}

/** runs of tiles split after each blank: a word and the space after it */
const words = (tiles: Tile[]): Tile[][] =>
  tiles.reduce<Tile[][]>((ws, t, i) => (i === 0 || !tiles[i - 1].c.trim() ? ws.push([t]) : ws[ws.length - 1].push(t), ws), [])

const ms = (n: number) => `${Math.round(n)}ms`

/** Leaf j of a tile: when its top and bottom halves show (start, length), per the split-flap order. */
function leaf(t: Tile, j: number, end: number): CSSProperties {
  const k = t.g.length - 1
  const ta = j === 0 ? 0 : t.d + (j - 1) * FLIP_MS
  const te = j < k ? t.d + j * FLIP_MS + FLIP_MS / 2 : end + FADE_MS
  const ba = j === 0 ? 0 : t.d + (j - 1) * FLIP_MS + FLIP_MS / 2
  const be = j < k ? t.d + (j + 1) * FLIP_MS : end + FADE_MS
  return { '--j': j, '--ta': ms(ta), '--tw': ms(te - ta), '--ba': ms(ba), '--bw': ms(be - ba) } as CSSProperties
}

/** The real text plus its flap overlay. `prev`: see board(); `delay`: ms before the first tile flips. */
export function FlapText({ text, prev = null, delay = 0 }: { text: string; prev?: string | null; delay?: number }) {
  return <Board text={text} b={board(text, prev, delay)} />
}

/** A count on the board: its changed digits flip from the previous count's when every number shown on the way is 2
    or more (the word after it stays 'links' throughout, as the 'type' ticker); otherwise it rises in. */
export function FlapCount({ value, from }: { value: number; from: number | null }) {
  const text = value.toLocaleString()
  const b = board(text, from === null ? null : from.toLocaleString(), COUNT_DELAY_MS)
  if (from !== null && from >= 2 && value >= 2 && passes(b).every((n) => n >= 2)) return <Board text={text} b={b} />
  return <span className="flap-rise">{text}</span>
}

function Board({ text, b: { tiles, end } }: { text: string; b: ReturnType<typeof board> }) {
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
