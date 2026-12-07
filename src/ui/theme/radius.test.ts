// Pass 3, T2 / P3-007: every control and surface reads its corner from --radius. Vitest loads no CSS: read it untyped.
import { expect, test } from 'vitest'
import { BUILTINS } from '../../theme/builtins'

const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string; readdirSync(p: string, o: { recursive: true }): string[] }
const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const dir = root + '/src/ui/theme/'
const css = (f: string) => fs.readFileSync(dir + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rules = (f: string) => [...css(f).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sel: sel.trim(), body }))

// Every CSS file under src (paths relative to src/ui/theme/), except:
// - index.css: the Tailwind entry, no component rules of its own
// - howitworks-scenes.css: the How it works figures draw miniature scenes (pictures of devices), not controls
const EXCLUDE = /(^|\/)index\.css$|howitworks-scenes\.css$/
const SCAN = fs.readdirSync(root + '/src', { recursive: true })
  .filter((f) => f.endsWith('.css') && !EXCLUDE.test(f))
  .map((f) => '../../' + f)
// shapes that keep their own corner: dots, rings, pills (st-delta, st-pill, dt-fn count badge), switches, pictograms
// (gh-sq), plot marks (stats tracks, meters, legend swatches), and the inner joints of a segmented control (tp-seg
// label: square inside, its ends take --radius)
const OWN = /\.(stp-n|ch-dot|sw-track|sw-knob|chk-i|tile-dots i|gp-o\.cur::after|short-pill|fav\.picto|st-track|st-meter|st-legend i|st-delta|st-pill|dt-fn|gh-sq|tp-seg label)\b/

test('P3-007: no hard-coded corner on a control or surface (every CSS file)', () => {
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
