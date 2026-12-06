import { describe, expect, it } from 'vitest'
import { BUILTINS } from '../../theme/builtins'
import { contrast, flatten, mixOver } from '../../theme/contrast'
import type { ThemeId } from '../../theme/types'

// Vitest doesn't load CSS: read stats.css untyped (see slotsContrast.test.ts).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = fs.readFileSync(cwd + '/src/ui/theme/stats.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const tint = Number(/--st-tint:\s*([\d.]+)%/.exec(css)?.[1]) / 100

describe('stats card contrast', () => {
  it('tag tiles and the delta chip tint the surface with --st-tint', () => {
    expect(tint).toBeGreaterThan(0.1)
    expect(css).toMatch(/\.st-tiles li \{[^}]*background:\s*color-mix\(in srgb, var\(--tag\) var\(--st-tint\), var\(--surface\)\)/)
    expect(css).toMatch(/\.st-delta \{[^}]*background:\s*color-mix\(in srgb, var\(--ok\) var\(--st-tint\), var\(--surface\)\)/)
  })
  it('the chart line sits on a --line-3 casing wider than itself', () => {
    expect(css).toMatch(/\.st-case \{[^}]*stroke:\s*var\(--line-3\);\s*stroke-width:\s*4;/)
  })
  it('a custom tag colour at the extremes still holds AA (pure white on dark, pure black on light)', () => {
    for (const id of Object.keys(BUILTINS) as ThemeId[]) {
      for (const [mode, c] of [['dark', '#ffffff'], ['light', '#000000']] as const) {
        const t = BUILTINS[id][mode]
        const tile = mixOver(c, flatten(t.surface, t.bg), tint)!
        expect(contrast(t.fg2, tile), `${id} ${mode}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
  it('accent is never a text colour', () => {
    expect(css).not.toMatch(/(^|[;{\s])color:\s*var\(--accent\)/)
  })
  for (const id of Object.keys(BUILTINS) as ThemeId[]) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${id} ${mode}: fg and fg-2 hold AA on every tint`, () => {
        const t = BUILTINS[id][mode]
        const ground = flatten(t.surface, t.bg)
        expect(contrast(t.line3, ground), 'chart casing (--line-3) on surface').toBeGreaterThanOrEqual(3)
        for (const c of [t.tag1, t.tag2, t.tag3, t.tag4, t.ok, t.bad]) {
          const tile = mixOver(c, ground, tint)!
          expect(contrast(t.fg, tile), `fg on ${c}`).toBeGreaterThanOrEqual(4.5)
          expect(contrast(t.fg2, tile), `fg-2 on ${c}`).toBeGreaterThanOrEqual(4.5)
        }
      })
    }
  }
})
