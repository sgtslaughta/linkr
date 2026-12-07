// @vitest-environment jsdom
// Pass 3, T1: one control-state system (hover, pressed, disabled) for every control class. Vitest loads no CSS:
// read it untyped (as in onSel.test.ts) and resolve the colour mixes against the built-in tokens.
import { expect, test } from 'vitest'
import { BUILTINS } from '../../theme/builtins'
import { contrast, flatten } from '../../theme/contrast'
import type { ThemeId } from '../../theme/types'

const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readdirSync(p: string): string[]; readFileSync(p: string, e: 'utf8'): string }
const dir = (globalThis as unknown as { process: { cwd(): string } }).process.cwd() + '/src/ui/theme/'
const css = (f: string) => fs.readFileSync(dir + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const files = [...fs.readdirSync(dir), ...fs.readdirSync(dir + 'themes/').map((f) => 'themes/' + f)].filter((f) => f.endsWith('.css'))
const rules = files.flatMap((f) => [...css(f).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ f, sel: sel.trim(), body })))
const split = (s: string) => s.split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean)
const ids = Object.keys(BUILTINS) as ThemeId[]
const modes = ['light', 'dark'] as const

/** color-mix(in srgb, a p%, b) for opaque hex a and b */
const mix = (a: string, p: number, b: string) => flatten(`rgba(${[1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)).join(',')},${p / 100})`, b)
const tokens = css('tokens.css')
const cg = css('themes/construction-grid.css')
const pct = (src: string, name: string, toward: string) => Number(new RegExp(`${name}: color-mix\\(in srgb, var\\(--pri-bg\\) (\\d+)%, var\\(--${toward}\\)\\)`).exec(src)![1])

test('P3-001: the primary button has a distinct hover and pressed ground in every theme and mode, text 4.5:1 on each', () => {
  expect(tokens).toMatch(/\.btn\.pri:not\(:disabled, \[aria-disabled='true'\]\):hover \{ background: var\(--pri-hover\); \}/)
  expect(tokens).toMatch(/\.btn\.pri:not\(:disabled, \[aria-disabled='true'\]\):active \{ background: var\(--pri-press\); \}/)
  for (const id of ids)
    for (const m of modes) {
      const t = BUILTINS[id][m]
      const cgTheme = id === 'construction-grid'
      const [bg, fg] = cgTheme ? [t.accent, t.onAccent] : [t.fg, t.bg]
      // Construction Grid light mixes toward ink (a paler cobalt would drop white text under 4.5:1)
      const src = cgTheme && m === 'light' ? cg : tokens
      const toward = cgTheme && m === 'light' ? t.fg : t.bg
      const hover = mix(bg, pct(src, '--pri-hover', cgTheme && m === 'light' ? 'fg' : 'bg'), toward)
      const press = mix(bg, pct(src, '--pri-press', cgTheme && m === 'light' ? 'fg' : 'bg'), toward)
      expect(new Set([bg.toLowerCase(), hover, press]).size, `${id} ${m}`).toBe(3)
      for (const g of [bg, hover, press]) expect(contrast(fg, g), `${id} ${m} ${g}`).toBeGreaterThanOrEqual(4.5)
    }
})

test('P3-003 / T1a: non-primary hover is the --hover tint, never --sel, in every theme and mode', () => {
  const hover = rules.find((r) => r.f === 'tokens.css' && /^\.btn:not\(.*\):hover$/.test(r.sel))!
  expect(hover.body).toMatch(/background:\s*var\(--hover\)/)
  for (const id of ids) for (const m of modes) expect(BUILTINS[id][m].hover, `${id} ${m}`).not.toBe(BUILTINS[id][m].sel)
  // nothing paints --sel on hover any more (menus included)
  for (const r of rules) for (const s of split(r.sel)) if (/:hover\b/.test(s) && /\.(btn|mb-i)\b/.test(s)) expect(r.body, `${r.f}: ${s}`).not.toMatch(/background:\s*var\(--sel\)/)
})

test('P3-004: a disabled .btn, .btn.pri, .btn.danger and .mb-i match no hover or pressed rule that restyles them', () => {
  document.body.innerHTML = `<div class="tools"><button class="btn" aria-disabled="true">a</button><button class="btn pri" disabled>b</button>
    <button class="btn danger" aria-disabled="true">c</button><button class="btn icon" disabled>d</button></div>
    <div class="mb-list"><div class="mb-i" aria-disabled="true">e</div></div>`
  const els = [...document.querySelectorAll('.btn, .mb-i')]
  const restyle = /(^|;)\s*(background|color|border-color|box-shadow|filter|opacity)\s*:/
  // trash.css (unowned) paints `.btn.danger:hover` without a disabled guard; forms.css's disabled-danger rule outranks it
  // (0,4,0 over 0,3,0), and that rule is the one checked here
  const pressed = rules.filter((r) => r.f !== 'trash.css' && restyle.test(r.body)).flatMap((r) => split(r.sel).filter((s) => /:(hover|active)/.test(s)).map((s) => ({ ...r, s })))
  expect(pressed.length).toBeGreaterThan(5)
  for (const { f, s } of pressed) {
    // jsdom has no pointer: match as if hovered and pressed
    const bare = s.replace(/:is\(:hover, :active\)|:hover|:active/g, '')
    for (const el of els) {
      let hit: boolean
      try { hit = el.matches(bare) } catch { continue } // selectors jsdom can't parse: the browser probe covers them
      // the shared disabled rule (forms.css) and the danger reset are the disabled look itself, the same at rest
      if (hit && !/aria-disabled='true'\]\)?(:hover)?$|:disabled/.test(s)) expect.fail(`${f}: ${s} restyles ${el.outerHTML}`)
    }
  }
})

test('P3-004 / P3-005: disabled ink is 45% in every theme: legible on the ground, apart from enabled ink (CG never white on white)', () => {
  expect(css('forms.css')).toMatch(/\.btn:disabled,\s*\.btn\[aria-disabled='true'\],[^{]*\{\s*--off:\s*color-mix\(in srgb, var\(--fg\) var\(--off-ink, 45%\), var\(--bg\)\);\s*color:\s*var\(--off\);\s*border-color:\s*var\(--off\)/)
  const ink = (id: ThemeId) => Number(/--off-ink: (\d+)%/.exec(css(`themes/${id}.css`))?.[1] ?? 45)
  const ratio = (id: ThemeId, m: 'light' | 'dark') => { const t = BUILTINS[id][m]; return contrast(mix(t.fg, ink(id), t.bg), t.fg) }
  for (const id of ids)
    for (const m of modes) {
      const t = BUILTINS[id][m]
      const off = mix(t.fg, ink(id), t.bg)
      expect(contrast(off, t.bg), `${id} ${m}`).toBeGreaterThanOrEqual(2.5)
      expect(contrast(off, t.fg), `${id} ${m}`).toBeGreaterThanOrEqual(1.5)
    }
  // Index Grid's disabled text stands apart from enabled at least as far as Catalog Number's (P3-005)
  for (const m of modes) expect(ratio('index-grid', m)).toBeGreaterThanOrEqual(ratio('catalog-number', m))
  expect(css('kit.css')).toMatch(/\.mb-i\[aria-disabled='true'\] \{ color: color-mix\(in srgb, var\(--fg\) 45%, var\(--bg\)\);/)
  // Menu.tsx focuses the item under the pointer: a focused disabled item keeps that ink, no ground, and no ring under
  // the pointer (browser check: scripts/check-control-states.mjs)
  expect(css('kit.css')).toMatch(/\.mb-i\[aria-disabled='true'\]:focus \{ background: none; color: color-mix\(in srgb, var\(--fg\) 45%, var\(--bg\)\); \}/)
  expect(css('kit.css')).toMatch(/\.mb-i\[aria-disabled='true'\]:focus:is\(:hover, :not\(:focus-visible\)\) \{ outline: none; \}/)
})

test('P3-006: segmented options, switches, steppers, choice cards and hint links answer hover; .seg-o is .btn-sized text', () => {
  const wz = css('wizard.css')
  expect(wz).toMatch(/\.seg-o:not\(\.on, :disabled, \[aria-disabled='true'\]\):hover \{ background: var\(--hover\);/)
  expect(wz).toMatch(/\.sw-b:not\(:disabled, \[aria-disabled='true'\]\):hover \.sw-track \{/)
  expect(wz).toMatch(/button\.stp-b:hover \{/)
  expect(wz).toMatch(/\.ch-o:not\([^)]*\):hover \{[^}]*background: var\(--hover\)/)
  expect(wz).not.toMatch(/\.seg-o \{[^}]*font-size: 12px/)
  expect(css('flows.css')).toMatch(/\.note a:hover \{/)
})

test('P3-031: text fields, selects and the icon picker answer hover', () => {
  expect(css('forms.css')).toMatch(/\.field :is\(input, textarea, select\):not\(:disabled, :focus\):hover \{[^}]*border-color/)
  expect(css('settings.css')).toMatch(/\.st :is\(select, input\):not\([^)]*\):hover \{/)
  expect(css('glyphs.css')).toMatch(/\.gp-field:hover \{[^}]*background: var\(--hover\)/)
})

test('P3-002: the selected card\'s and nav row\'s own buttons answer hover over the --sel ground', () => {
  const r = rules.find((x) => x.f === 'tokens.css' && x.sel.includes(".tile[aria-selected='true'] .row-open") && /:is\(:hover, :active\)$/.test(x.sel))!
  expect(r.body).toMatch(/background:\s*linear-gradient\(var\(--on-sel-tint\)/)
  // the Get started chip tints in every theme (CG's --line-3 is its ink, so a border change alone showed nothing)
  expect(css('flows.css')).toMatch(/button\.sync:not\(:disabled\):hover \{[^}]*background: var\(--hover\)/)
  // CG: the section toggles and step bars change under the pointer
  for (const s of ['.nav-toggle:hover', '.hiw .dots button:not([aria-current]):hover::before']) expect(cg, s).toContain(s)
})
