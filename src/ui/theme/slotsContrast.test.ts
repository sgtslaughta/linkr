import { describe, expect, it } from 'vitest'
import { BUILTINS } from '../../theme/builtins'
import { contrast, flatten } from '../../theme/contrast'
import type { ThemeId } from '../../theme/types'

// Vitest doesn't load CSS: read slots.css untyped (see onSel.test.ts).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = fs.readFileSync(cwd + '/src/ui/theme/slots.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rule = (sel: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, s]) => s.trim() === sel)?.[2] ?? ''
const decl = (body: string, prop: string) => new RegExp(`${prop}:\\s*([^;]+);`).exec(body)?.[1].trim() ?? ''

const picto = rule('.fav.picto')
const pictoBg = decl(picto, '--picto-bg')
const pictoFg = decl(picto, '--picto-fg')

describe('slot contrast', () => {
  it('pictogram glyph reads on its square', () => {
    expect(contrast(pictoFg, pictoBg)).toBeGreaterThanOrEqual(4.5)
    // the square's edge is --line-3 (>=3:1 on bg/surface, builtins.test.ts), so it shows on dark grounds
    expect(picto).toMatch(/box-shadow:\s*inset 0 0 0 1px var\(--line-3\)/)
  })
  it('selected rows and cards draw the gate-code bar in --on-sel', () => {
    expect(rule(":is(.row, .tile)[aria-selected='true'] .short-gate-code")).toMatch(/border-left-color:\s*var\(--on-sel\)/)
  })
  it('selected rows and cards outline pills, chips and pictograms in --on-sel', () => {
    const sel = rule(":is(.row, .tile)[aria-selected='true'] :is(.short-pill, .chip, .fav.picto)")
    expect(sel).toMatch(/background:\s*none/)
    expect(sel).toMatch(/color:\s*var\(--on-sel\)/)
    expect(sel).toMatch(/box-shadow:\s*inset 0 0 0 1px var\(--on-sel\)/)
  })
  it('accent is never a text colour', () => {
    expect(css).not.toMatch(/(^|[;{\s])color:\s*var\(--accent(-use)?\)/)
  })
  for (const id of Object.keys(BUILTINS) as ThemeId[]) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${id} ${mode}`, () => {
        const t = BUILTINS[id][mode]
        const selGround = flatten(t.sel, t.bg)
        // selected: glyph, outline and text in --on-sel on the --sel ground
        expect(contrast(t.onSel, selGround), 'on-sel/sel').toBeGreaterThanOrEqual(4.5)
        // unselected chips and pills: row text (--fg-2) on --chip over the ground
        for (const g of [t.bg, t.surface]) {
          const chip = flatten(t.chip, g)
          expect(contrast(t.fg2, chip), `fg2/chip on ${g}`).toBeGreaterThanOrEqual(4.5)
        }
      })
    }
  }
})
