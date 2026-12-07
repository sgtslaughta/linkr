// Pass 3, T2 / P3-007: every control and surface reads its corner from --radius. Vitest loads no CSS: read it untyped.
import { expect, test } from 'vitest'
import { BUILTINS } from '../../theme/builtins'

const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const dir = (globalThis as unknown as { process: { cwd(): string } }).process.cwd() + '/src/ui/theme/'
const css = (f: string) => fs.readFileSync(dir + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rules = (f: string) => [...css(f).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sel: sel.trim(), body }))

// Batch A's files; the controller widens this to every CSS file once the other batches land.
const SCAN = ['tokens.css', 'forms.css', 'flows.css', 'kit.css', 'dialog.css', 'settings.css', 'wizard.css', 'sources.css', 'glyphs.css', 'selection.css', 'tiles.css', 'dupes.css', 'titleMotion.css',
  'themes/catalog-number.css', 'themes/index-grid.css', 'themes/construction-grid.css', 'themes/terminal-yellow.css']
// shapes that keep their own corner: dots, rings, pills, switches, pictograms, plot marks
const OWN = /\.(stp-n|ch-dot|sw-track|sw-knob|chk-i|tile-dots i|gp-o\.cur::after|short-pill|fav\.picto|st-track i)\b|50%/

test('P3-007: no hard-coded corner on a control or surface (A-owned CSS)', () => {
  const bad = SCAN.flatMap((f) => rules(f)
    // a value with a length outside var(): `0 var(--radius) …` is fine, `2px` or a bare `0` is not
    .filter((r) => [...r.body.matchAll(/border-radius:\s*([^;]+)/g)].some(([, v]) => v.trim() === '0' || (!v.includes('var(--radius') && /\d(px|em|rem)/.test(v))) && !OWN.test(r.sel))
    .map((r) => `${f}: ${r.sel}`))
  expect(bad).toEqual([])
})

test('P3-007: buttons, fields, selects, dialogs and menus use --radius; TY 6px, IG and CG 0, CN 2px', () => {
  expect(css('tokens.css')).toMatch(/\.btn \{[^}]*border-radius: var\(--radius\);/)
  expect(css('forms.css')).toMatch(/\.field textarea \{[^}]*border-radius: var\(--radius\);/)
  expect(css('flows.css')).toMatch(/\.field select \{[^}]*border-radius: var\(--radius\);/)
  expect(css('kit.css')).toMatch(/\.modal \{[^}]*border-radius: var\(--radius\);/)
  expect(css('kit.css')).toMatch(/\.mb-list \{[^}]*border-radius: var\(--radius\);/)
  // the old TY-only override for buttons is gone: TY gets 6px from its token like every theme
  expect(css('themes/terminal-yellow.css')).not.toMatch(/:is\(\.btn\b/)
  const r = (id: keyof typeof BUILTINS) => BUILTINS[id].light.radius
  expect([r('terminal-yellow'), r('index-grid'), r('construction-grid'), r('catalog-number')]).toEqual(['6px', '0', '0', '2px'])
  // TY's 1.5px border reaches controls and fields
  expect(css('tokens.css')).toMatch(/\.btn \{[^}]*border: var\(--border-w\) solid var\(--fg\);/)
  expect(BUILTINS['terminal-yellow'].light.borderW).toBe('1.5px')
})
