import { describe, expect, test } from 'vitest'
import { BUILTINS } from '../../../theme/builtins'
import { contrast, flatten } from '../../../theme/contrast'
import { normalizeThemeSettings } from '../../../theme/normalize'
import type { ThemeId } from '../../../theme/types'

// Topographic texture (slots.texture). Vitest doesn't load CSS: read the files untyped (see onSel.test.ts).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const read = (p: string) => fs.readFileSync(`${cwd}/src/${p}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const slots = read('ui/theme/slots.css')
const svg = fs.readFileSync(`${cwd}/src/assets/topo.svg`, 'utf8')
const rule = (css: string, sel: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, s]) => s.trim() === sel)?.[2] ?? ''
const topo = (css: string, sel: string) => /--topo:\s*([^;]+);/.exec(rule(css, sel))?.[1].trim() ?? ''

describe('topographic texture', () => {
  test('on by default in Terminal Yellow only', () => {
    for (const id of Object.keys(BUILTINS) as ThemeId[]) expect(BUILTINS[id].slots.texture, id).toBe(id === 'terminal-yellow' ? 'topo' : 'none')
  })
  test('slots.texture validates', () => {
    expect(normalizeThemeSettings({ slots: { texture: 'none' } }).theme.slots).toEqual({ texture: 'none' })
    expect(normalizeThemeSettings({ slots: { texture: 'lava' } }).issues).toContain('Unknown value "lava" for slots.texture')
  })
  test('asset: small, strokes only, no style or script (CSP, airgap)', () => {
    expect(svg.length).toBeLessThan(15 * 1024)
    expect(svg).not.toMatch(/<style|<script|href=|url\(|https?:\/\/(?!www\.w3\.org)/i)
    expect(svg).toMatch(/fill="none"/)
  })
  test('css: a mask on the main panel layer, behind content, fading up from the bottom', () => {
    const main = rule(slots, "[data-texture='topo'] .main")
    expect(main).toMatch(/position:\s*relative/)
    expect(main).toMatch(/isolation:\s*isolate/)
    const layer = rule(slots, "[data-texture='topo'] .main::before")
    expect(layer).toMatch(/pointer-events:\s*none/)
    expect(layer).toMatch(/z-index:\s*-1/)
    expect(layer).toMatch(/bottom:\s*0/)
    expect(layer).toMatch(/height:\s*35%/)
    expect(layer).toMatch(/background-color:\s*var\(--topo\)/)
    expect(layer).toMatch(/mask:\s*url\(['"]?\.\.\/\.\.\/assets\/topo\.svg['"]?\)[^;]*,\s*linear-gradient\(to top/)
    expect(layer).toMatch(/mask-composite:\s*intersect/)
  })
  test('off under a background image, reduced transparency, more contrast, forced colours and print', () => {
    expect(rule(slots, ":root[data-bg][data-texture='topo'] .main::before")).toMatch(/content:\s*none/)
    const media = /@media ([^{]+)\{\s*\[data-texture='topo'\] \.main::before\s*\{\s*content:\s*none;?\s*\}/.exec(slots)?.[1] ?? ''
    for (const q of ['prefers-reduced-transparency: reduce', 'prefers-contrast: more', 'forced-colors: active', 'print']) expect(media).toContain(q)
  })
  test('selected rows, tiles and table rows keep a solid ground over it', () => {
    for (const el of ['.row', '.tile', '.dt-row']) {
      const sel = `[data-texture='topo'] ${el}[aria-selected='true']`
      expect(slots).toMatch(new RegExp(`${sel.replace(/[.[\]'-]/g, '\\$&')}[^{]*\\{[^}]*background:\\s*linear-gradient\\(var\\(--sel\\), var\\(--sel\\)\\) var\\(--surface\\)`))
    }
  })
  // Strongest point: an index contour (full stroke opacity) at the bottom edge (mask fully opaque).
  for (const id of Object.keys(BUILTINS) as ThemeId[]) {
    for (const mode of ['light', 'dark'] as const) {
      test(`${id} ${mode}: text keeps AA over the texture's strongest line`, () => {
        const t = BUILTINS[id][mode]
        // TY light darkened --fg-3 for the lines: it must stay a distinct step below --fg-2
        if (id === 'terminal-yellow') expect(contrast(t.fg2, t.fg3), 'fg2/fg3 step').toBeGreaterThanOrEqual(1.5)
        const line = topo(slots, `[data-texture='topo'][data-theme='${id}'][data-mode='${mode}']`) || topo(slots, `[data-texture='topo'][data-mode='${mode}']`)
        expect(line).toMatch(/^rgba\(/)
        for (const ground of [t.bg, t.surface]) {
          const under = flatten(line, ground)
          for (const c of [t.fg, t.fg2, t.fg3]) expect(contrast(c, under), `${c} on ${under}`).toBeGreaterThanOrEqual(4.5)
          // faint: the line itself never reads as a rule (lines are >= 3:1 in builtins)
          expect(contrast(under, ground)).toBeLessThan(1.76)
        }
      })
    }
  }
})
