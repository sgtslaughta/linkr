// @vitest-environment jsdom
// Polish pass 1, batch B: tokens, contrast and theme CSS (docs/polish/pass-1.md). Vitest loads no CSS: read it untyped.
import { expect, test } from 'vitest'
import { BUILTINS } from '../../theme/builtins'
import { contrast, flatten } from '../../theme/contrast'
import type { ThemeId } from '../../theme/types'

const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = (f: string) => fs.readFileSync(`${cwd}/src/ui/theme/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rules = (f: string) => [...css(f).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sel: sel.trim(), body }))
const split = (s: string) => s.split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean)
const ids = Object.keys(BUILTINS) as ThemeId[]
const modes = ['light', 'dark'] as const
/** color-mix(in srgb, a p, b) as rgb() */
const mix = (a: string, p: number, b: string) => flatten(`rgba(${[1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)).join(',')},${p})`, b)

test('P1-004: prose links (help, dialog footers) are underlined', () => {
  document.body.innerHTML = `<div class="help-body"><p><a href="#">x</a></p></div>
    <div class="modal-f"><span class="welcome-f"><a class="welcome-how" href="#">How</a></span><p class="note kh-foot"><a href="#">All topics</a></p><a class="btn" href="#">btn</a></div>`
  const sels = rules('help.css').filter((r) => /text-decoration:\s*underline/.test(r.body)).flatMap((r) => split(r.sel))
  const hit = (el: Element) => sels.some((s) => el.matches(s))
  for (const a of document.querySelectorAll('a:not(.btn)')) expect(hit(a), a.outerHTML).toBe(true)
  expect(hit(document.querySelector('a.btn')!)).toBe(false)
  // P1-024: footer links reach a 24px target
  expect(css('keys.css')).toMatch(/\.kh-foot a\s*\{[^}]*padding-block:\s*4px/)
})

test('P1-005: --warn marks keep 3:1 on every ground; light mode has its own value', () => {
  for (const id of ids)
    for (const m of modes) {
      const t = BUILTINS[id][m]
      for (const g of [t.bg, t.surface]) expect(contrast(t.warn, g), `${id} ${m}`).toBeGreaterThanOrEqual(3)
    }
  expect(css('tokens.css')).toMatch(/\[data-mode='light'\]\s*\{[^}]*--warn:\s*#8a5a00/)
  // the DEMO / banner tag keeps its yellow sign: #111 on #ffc72c
  expect(css('flows.css')).toMatch(/\.banner-tag\s*\{[^}]*color:\s*#111;\s*background:\s*#ffc72c/)
  expect(contrast('#111111', '#ffc72c')).toBeGreaterThanOrEqual(4.5)
})

test('P1-014 / P1-015: programmatically focused headings and regions draw no ring or halo', () => {
  document.documentElement.dataset.mode = 'light'
  document.body.innerHTML = `<h3 class="wz-h" tabindex="-1">Step</h3><main class="main trash" tabindex="-1"></main><div role="menuitem" tabindex="-1">m</div>`
  const strip = (s: string) => s.replace(/:focus-visible/g, '')
  const halo = rules('tokens.css').find((r) => /box-shadow:\s*0 0 0 6px/.test(r.body))!
  expect(halo.sel).toBe("[data-mode='light'] :focus-visible") // specificity 0,2,0
  const none = rules('tokens.css').find((r) => /outline:\s*none;\s*box-shadow:\s*none/.test(r.body) && r.sel.includes("[tabindex='-1']:focus-visible"))!
  expect(none.sel).toMatch(/^:is\([^)]*\)\[tabindex='-1'\]:focus-visible$/) // 0,3,0 at least: beats the halo
  for (const el of document.querySelectorAll('h3, main')) expect(el.matches(strip(none.sel)), el.tagName).toBe(true)
  // a roving menu item (tabindex -1, focused by arrow keys) keeps its ring
  expect(document.querySelector('[role=menuitem]')!.matches(strip(none.sel))).toBe(false)
  // CG rings are cobalt (spec §13: red only for tiny markers)
  for (const m of modes) expect(BUILTINS['construction-grid'][m].focus).toBe(BUILTINS['construction-grid'][m].accent)
})

test('P1-017: the CG primary fill skips disabled buttons', () => {
  // CG sets the primary ink (--pri-bg); the shared disabled rule (forms.css, after tokens.css) clears the fill
  expect(css('themes/construction-grid.css')).toMatch(/\.btn \{ --pri-bg: var\(--accent\); --pri-fg: var\(--on-accent\); \}/)
  expect(css('forms.css')).toMatch(/\.btn\[aria-disabled='true'\],[^{]*\{[^}]*background:\s*none/)
})

test('P1-018: CG disabled controls read as disabled yet legible', () => {
  expect(css('forms.css')).toMatch(/\.btn:disabled,[^{]*\{[^}]*--off:\s*color-mix\(in srgb, var\(--fg\) var\(--off-ink, 45%\), var\(--bg\)\)/)
  for (const m of modes) {
    const t = BUILTINS['construction-grid'][m]
    const off = mix(t.fg, 0.45, t.bg)
    expect(contrast(off, t.bg), m).toBeGreaterThanOrEqual(3)
    expect(contrast(off, t.fg), m).toBeGreaterThanOrEqual(1.5)
  }
})

test('P1-019 (R13): TY current step is framed in ink (--fg), yellow progress inside', () => {
  const t = BUILTINS['terminal-yellow'].light
  expect(contrast(t.fg, t.bg)).toBeGreaterThanOrEqual(3)
  expect(contrast(t.fg, t.line)).toBeGreaterThanOrEqual(3) // the inactive segments
  expect(css('themes/terminal-yellow.css')).toMatch(/\] \.hiw \.dots button\[aria-current\]::before\s*\{[^}]*var\(--fg\)/)
})

test('P1-020: code, kbd, pre and the YAML editor are monospace in CG and TY', () => {
  for (const f of ['construction-grid', 'terminal-yellow'])
    expect(css(`themes/${f}.css`), f).toMatch(/:is\(code, kbd, samp, pre, \.code, \.yaml-err, \.cm-editor\)\s*\{[^}]*--mono:\s*var\(--mono-code, 'JetBrains Mono'/)
  expect(css('tokens.css')).toMatch(/:where\([^)]*\) > code\s*\{[^}]*background:\s*var\(--chip\)/)
})

test('P1-022: native checkboxes and radios take the theme ink', () => {
  expect(css('tokens.css')).toMatch(/:where\(input\[type='checkbox'\], input\[type='radio'\]\)\s*\{[^}]*accent-color:\s*var\(--fg\)/)
})

test('P1-023: import/export radios draw a --line-3 ring (>= 3:1 everywhere)', () => {
  expect(css('importExport.css')).toMatch(/\.choice-row input\[type='radio'\]\s*\{[^}]*appearance:\s*none[^}]*border:[^;]*var\(--line-3\)/)
  for (const id of ids) for (const m of modes) expect(contrast(BUILTINS[id][m].line3, BUILTINS[id][m].bg), `${id} ${m}`).toBeGreaterThanOrEqual(3)
})

test('P1-025: a focused disabled menu item is not painted as selected', () => {
  const tokens = rules('tokens.css')
  for (const r of tokens) expect(split(r.sel.replace(/^:is\(|\)\s*:focus-visible$|\):focus-visible$/g, ''))).not.toContain(".mb-i[aria-disabled='true']:focus")
  // P3-004: no ground at all, and the resting 45% ink (the pointer focuses items as it moves)
  expect(css('kit.css')).toMatch(/\.mb-i\[aria-disabled='true'\]:focus\s*\{[^}]*background:\s*none;[^}]*color:\s*color-mix\(in srgb, var\(--fg\) 45%, var\(--bg\)\)/)
})

test('P1-026 / P1-028 / P1-082: CG tag dots outlined on cobalt, IG hidden tag row, CG search plane', () => {
  const cg = css('themes/construction-grid.css')
  expect(cg).toMatch(/\.tile\[aria-selected='true'\] \.chip::before[^{]*\{[^}]*box-shadow:\s*0 0 0 1px var\(--on-sel\)/)
  expect(css('themes/index-grid.css')).toMatch(/\.tile \.tags\s*\{[^}]*row-gap:\s*24px/)
  expect(cg).toMatch(/\[data-kind='search'\][^{]*\.gh-h1[^{]*\{[^}]*white-space:\s*nowrap/)
})
