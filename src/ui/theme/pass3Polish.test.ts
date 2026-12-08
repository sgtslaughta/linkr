// Pass 3, batch A: layout, motion and theme-copy rows that live in CSS (docs/polish/pass-3.md). Vitest loads no CSS: read it untyped.
import { expect, test } from 'vitest'

const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const dir = (globalThis as unknown as { process: { cwd(): string } }).process.cwd() + '/src/ui/theme/'
const css = (f: string) => fs.readFileSync(dir + f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

test('P3-010: CG and TY Appearance sub-labels are sentence case; TY empty-state titles too', () => {
  for (const f of ['construction-grid', 'terminal-yellow'])
    expect(css(`themes/${f}.css`), f).toMatch(/:is\(\.tp legend, [^)]*\.ag-l[^)]*\) \{[^}]*letter-spacing: 0; text-transform: none;/)
  expect(css('themes/terminal-yellow.css')).toMatch(/\.empty-state-t \{[^}]*letter-spacing: 0; text-transform: none;/)
})

test('P3-011: the consent pair wraps as one unit', () => {
  expect(css('flows.css')).toMatch(/\.banner-acts \{ display: flex; flex-wrap: wrap;[^}]*margin-left: auto; \}/)
})

test('P3-033 (T3, T3a): the link sheet enters within 200ms; the arrival pulse keeps its 600ms; both stop under reduce', () => {
  const f = css('forms.css')
  const ms = Number(/\.sheet \{[^}]*animation: sheet-in (\d+)ms/.exec(f)![1])
  expect(ms).toBeLessThanOrEqual(200)
  expect(f).toMatch(/\.sheet\.attn\.pulse \{ animation: sheet-in \d+ms ease-out, attn-ring 600ms/)
  expect(f).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.sheet, \.sheet\.attn\.pulse \{ animation: none; \} \}/)
})

test('P3-034: the sheet dims the app below 1280px, where it would cover the top bar and cut the list', () => {
  expect(css('forms.css')).toMatch(/@media \(min-width: 1280px\) \{\s*\.sheet-scrim \{ display: none; \}/)
})

test('P3-035: a fix button never shrinks under its label; the message wraps beside it', () => {
  const f = css('forms.css')
  expect(f).toMatch(/\.field \.note-fix \.btn\.fix \{ flex: none; max-width: 100%; \}/)
  expect(f).toMatch(/\.field \.note-fix > small \{ flex: 1 1 12em; min-width: 0; \}/)
})

test('P3-037 / P3-038: conflict choices stay in view; the chosen version is framed (and tinted in CN)', () => {
  expect(css('flows.css')).toMatch(/\.modal-b \.conflicts \+ \.form-acts \{[^}]*position: sticky;[^}]*background: var\(--bg\);/)
  expect(css('flows.css')).toMatch(/\.c-opt\.on \{[^}]*box-shadow: inset 0 0 0 1px var\(--fg\);/)
  expect(css('themes/catalog-number.css')).toMatch(/\.c-opt\.on \{ background: var\(--chip\); \}/)
})

test('P3-040: phone menus never touch the screen edge', () => {
  const k = css('kit.css')
  expect(k).toMatch(/\.top \.mb-list:not\(\.ctx-menu\) \{ position: fixed; top: 48px; left: 8px; right: 8px;/)
  expect(k).toMatch(/\.mb-list:not\(\.ctx-menu\) \{ max-width: calc\(100vw - 16px\); \}/)
})

test('P3-029 / P3-030: letter tiles fill the icon box; cards in a row share its height (user override of P3-030)', () => {
  const t = css('tiles.css')
  expect(t).toMatch(/\.tiles-icon \.tile \.fav > \.ico-letter \{ width: 100% !important; height: 100% !important;/)
  expect(t).toMatch(/\.tiles \{[^}]*align-items: stretch;/)
  expect(t).toMatch(/grid-auto-rows: minmax\(calc\(var\(--rows\) \* var\(--cell\)\), auto\);[^}]*align-items: stretch;/)
})

test('P3-009 / P3-028 (T5a): CG card actions overlay the foot as 28px cells; the tags never collapse', () => {
  const cg = css('themes/construction-grid.css')
  expect(cg).toMatch(/\.tile-acts \.btn \{ width: 28px; height: 28px;/)
  expect(cg).toMatch(/\.tile-acts \{\s*position: absolute;\s*right: 0;\s*bottom: 100%;[^}]*background: var\(--surface\);/)
  expect(css('tiles.css')).not.toMatch(/tile-total|clip-path: inset\(50%\)/)
  // touch: the actions sit at the footer's end over a band the tags leave free, never over the card's text
  expect(cg).toMatch(/@media \(pointer: coarse\) \{[^@]*\.tile-acts \{ top: 0; bottom: 0;[^@]*\.tile \.tags \{ column-gap: 6px; padding-right: calc\(28px \+ var\(--border-w\)\); \}[^@]*\.tile:has\(\.row-move\) \.tags \{ padding-right: calc\(56px \+ var\(--border-w\)\); \}/)
  // at rest the overlay's opaque box is hidden with its buttons, so it never covers the tags
  expect(cg).toMatch(/@media \(hover: hover\) \{\s*\[data-theme='construction-grid'\] \.tile:not\(:hover, \[aria-selected='true'\], :focus-within\) \.tile-acts \{ visibility: hidden; \}/)
})
