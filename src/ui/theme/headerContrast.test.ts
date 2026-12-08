import { describe, expect, it } from 'vitest'
import { BUILTINS } from '../../theme/builtins'
import { contrast } from '../../theme/contrast'
import type { Tokens } from '../../theme/tokens'
import type { ThemeId } from '../../theme/types'

// Vitest doesn't load CSS: read header.css untyped (see onSel.test.ts).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = ['header.css', 'list.css'].map((f) => fs.readFileSync(cwd + '/src/ui/theme/' + f, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '')
const rule = (sel: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, s]) => s.trim() === sel)?.[2] ?? ''
const decl = (sel: string, prop: string) => new RegExp(`(?:^|[;{\\s])${prop}:\\s*([^;]+);`).exec(rule(sel))?.[1].trim() ?? ''
/** var(--on-accent) -> onAccent, var(--fg-3) -> fg3 */
const key = (v: string) => /^var\(--([a-z0-9-]+)\)$/.exec(v)![1].replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase()) as keyof Tokens

// [selector, property, its token, grounds it sits on, minimum ratio]
const ACCENT = ['accent'] as const
const PAGE = ['bg', 'surface'] as const
const checks: [string, string, string, readonly (keyof Tokens)[], number][] = [
  // other .mh headers (Trash)
  ['.mh:not(.gh) .n', 'color', 'var(--fg-3)', PAGE, 4.5],
  // plain (Catalog Number)
  ['.gh-plain .n', 'color', 'var(--fg-3)', PAGE, 4.5],
  // monumental-count (Index Grid): page ground (surface over a grid)
  ['.gh-path', 'color', 'var(--fg-3)', PAGE, 4.5],
  ['.gh-cap', 'color', 'var(--fg-3)', PAGE, 4.5],
  ['.gh-count', 'color', 'var(--fg)', PAGE, 3],
  ['.gh-chip', 'color', 'var(--fg)', PAGE, 4.5],
  ['.gh-chip', 'border-color', 'var(--line-3)', PAGE, 3],
  ['.gh-chip em', 'color', 'var(--fg-3)', PAGE, 4.5],
  // sign-band (Terminal Yellow) and header-plane (Construction Grid): accent grounds
  ['.gh-band', 'color', 'var(--on-accent)', ACCENT, 4.5],
  ['.gh-plane', 'color', 'var(--on-accent)', ACCENT, 4.5],
  ['.gh-ch + .gh-ch', 'border-left-color', 'var(--on-accent)', ACCENT, 3],
  ['.gh-band :focus-visible,\n.gh-plane :focus-visible', 'outline-color', 'var(--on-accent)', ACCENT, 3],
]

describe('group header contrast', () => {
  it('accent grounds paint --accent', () => {
    expect(decl('.gh-band', 'background')).toBe('var(--accent)')
    expect(decl('.gh-plane', 'background')).toBe('var(--accent)')
  })
  it('other .mh headers keep a mono count and a right-aligned action', () => {
    expect(decl('.mh:not(.gh) .n', 'font')).toMatch(/var\(--mono\)/)
    expect(decl('.mh:not(.gh) .btn', 'margin-left')).toBe('auto')
  })
  it('bands bleed by the main padding', () => {
    expect(decl('.main', 'padding')).toBe('0 var(--main-x)')
    expect(decl('.gh-band', 'margin-inline')).toBe('calc(-1 * var(--main-x))')
    expect(decl('.gh-plane', 'margin-inline')).toBe('calc(-1 * var(--main-x))')
  })
  it('lit numeral cells take the plane text colour', () => {
    expect(decl('.gn [data-on]', 'background')).toBe('currentColor')
  })
  it('rings on accent grounds are inset, no outset shadow', () => {
    const sel = '.gh-band :focus-visible,\n.gh-plane :focus-visible'
    expect(decl(sel, 'outline-offset')).toBe('-2px')
    expect(decl(sel, 'box-shadow')).toBe('none')
  })
  it('header text never uses --fg on an accent ground', () => {
    for (const s of ['.gh-band', '.gh-plane']) expect(rule(s)).not.toMatch(/color:\s*var\(--fg/)
  })
  for (const [sel, prop, v] of checks) it(`${sel} ${prop} is ${v}`, () => expect(decl(sel, prop)).toBe(v))
  for (const id of Object.keys(BUILTINS) as ThemeId[]) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${id} ${mode}`, () => {
        const t = BUILTINS[id][mode]
        for (const [sel, prop, v, grounds, min] of checks)
          for (const g of grounds) expect(contrast(t[key(v)], t[g]), `${sel} ${prop} on ${g}`).toBeGreaterThanOrEqual(min)
        // GridNumeral lit cells (currentColor = --on-accent) vs the plane
        expect(contrast(t.onAccent, t.accent), 'numeral cells').toBeGreaterThanOrEqual(3)
      })
    }
  }
})
