import { describe, expect, it } from 'vitest'
import { BUILTINS, DEFAULT_THEME_ID } from './builtins'
import { contrast, flatten } from './contrast'
import { TOKEN_KEYS } from './tokens'
import type { ThemeId } from './types'

const ids = Object.keys(BUILTINS) as ThemeId[]

describe('builtins', () => {
  it('has four themes, default Catalog Number', () => {
    expect([...ids].sort()).toEqual(['catalog-number', 'construction-grid', 'index-grid', 'terminal-yellow'])
    expect(BUILTINS[DEFAULT_THEME_ID].name).toBe('Catalog Number')
  })
  it('Catalog Number dark is pure black', () => {
    const t = BUILTINS['catalog-number'].dark
    expect([t.bg, t.surface]).toEqual(['#000000', '#000000'])
  })
  for (const id of ids) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${id} ${mode}: tokens + AA`, () => {
        const t = BUILTINS[id][mode]
        for (const k of TOKEN_KEYS) expect(t[k], k).toBeTruthy()
        const text: [string, string, string][] = [
          ['fg', t.fg, t.bg], ['fg2', t.fg2, t.bg], ['fg3', t.fg3, t.bg],
          ['fg/surface', t.fg, t.surface], ['fg2/surface', t.fg2, t.surface], ['fg3/surface', t.fg3, t.surface],
          ['onAccent', t.onAccent, t.accent],
          ['onSel/sel', t.onSel, flatten(t.sel, t.bg)],
          ['onSel/sel on surface', t.onSel, flatten(t.sel, t.surface)],
          ['onNav', t.onNav, t.nav],
        ]
        for (const [n, f, b] of text) expect(contrast(f, b), n).toBeGreaterThanOrEqual(4.5)
        expect(contrast(t.focus, t.bg), 'focus').toBeGreaterThanOrEqual(3)
        expect(contrast(t.line3, t.bg), 'line3').toBeGreaterThanOrEqual(3)
        expect(contrast(t.focus, t.surface), 'focus/surface').toBeGreaterThanOrEqual(3)
        expect(contrast(t.line3, t.surface), 'line3/surface').toBeGreaterThanOrEqual(3)
        // The global (outset) ring sits on whatever ground surrounds the control.
        for (const [n, g] of [['bg', t.bg], ['surface', t.surface], ['nav', t.nav]]) expect(contrast(t.focus, g), `focus/${n}`).toBeGreaterThanOrEqual(3)
        // On a --sel ground rings are inset in --on-sel (tokens.css).
        expect(contrast(t.onSel, flatten(t.sel, t.bg)), 'ring on sel').toBeGreaterThanOrEqual(3)
      })
    }
  }
  it('Catalog Number red accent: text 4.5:1 on bg, surface and --sel; marks 3:1; fill carries onAccent', () => {
    for (const mode of ['dark', 'light'] as const) {
      const t = BUILTINS['catalog-number'][mode]
      expect(t.focus, 'P2-011: focus is ink, not the error red').toBe(t.fg)
      for (const [n, g] of [['bg', t.bg], ['surface', t.surface], ['sel', flatten(t.sel, t.bg)]])
        expect(contrast(t.accent, g), `${mode} accent/${n}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.accent, t.bg)).toBeGreaterThanOrEqual(3)
      expect(contrast(t.onAccent, t.accent), `${mode} onAccent`).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('P2-005: Catalog Number and Index Grid prefix the catalog number LR-', () => {
    for (const id of ['catalog-number', 'index-grid'] as const) expect(BUILTINS[id].slots.shortPrefix).toBe('LR-')
  })
  it('P2-012 (Q10): Index Grid selection is a tint, not the solid accent', () => {
    for (const mode of ['dark', 'light'] as const) {
      const t = BUILTINS['index-grid'][mode]
      expect(t.sel).not.toBe(t.accent)
      expect(t.sel).toMatch(/^rgba\(255,79,31,0?\.\d+\)$/)
    }
  })
  it('distinct (bg, accent) per mode', () => {
    for (const mode of ['light', 'dark'] as const) {
      const keys = ids.map((i) => [BUILTINS[i][mode].bg, BUILTINS[i][mode].accent].join('|'))
      expect(new Set(keys).size).toBe(4)
    }
  })
  it('Index Grid differs from Construction Grid', () => {
    const a = BUILTINS['index-grid'], b = BUILTINS['construction-grid']
    expect(a.native).not.toBe(b.native)
    expect(a.slots.grid).not.toBe(b.slots.grid)
    expect(a.slots.header).not.toBe(b.slots.header)
    expect(a.light.accent).not.toBe(b.light.accent)
    expect(a.dark.accent).not.toBe(b.dark.accent)
    expect(a.light.sans).not.toBe(b.light.sans)
  })
})
