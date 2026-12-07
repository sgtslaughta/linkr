// Polish pass 2, batch A: theme fidelity in the shared components (docs/polish/pass-2.md). Vitest loads no CSS: read it untyped.
import { expect, test } from 'vitest'

const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = (f: string) => fs.readFileSync(`${cwd}/src/ui/theme/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

test('P2-004 (Q11): the chart reads --st-ink/--st-fill; CN draws no area, IG no orange', () => {
  const stats = css('stats.css')
  expect(stats).toMatch(/\.st-stop0\s*\{[^}]*stop-color:\s*var\(--st-ink\);\s*stop-opacity:\s*var\(--st-fill\)/)
  expect(stats).toMatch(/\.st-line\s*\{[^}]*stroke:\s*var\(--st-ink\)/)
  expect(stats).not.toMatch(/(stop-color|stroke|background):\s*var\(--accent\)/)
  expect(css('themes/catalog-number.css')).toMatch(/\.stats\s*\{\s*--st-ink:\s*var\(--fg\);\s*--st-fill:\s*0;/)
  expect(css('themes/index-grid.css')).toMatch(/\.stats\s*\{\s*--st-ink:\s*var\(--fg\);/)
})

test('P2-004: Catalog Number keeps red off the catalog number, the list rule and the headline count', () => {
  const cn = css('themes/catalog-number.css')
  expect(cn).not.toMatch(/--cn-ink/)
  expect(cn).toMatch(/\.main > \.mh\s*\{\s*border-bottom:\s*2px solid var\(--fg\)/)
})

test('P2-012 (Q10): Index Grid paints the solid accent on the active nav item only', () => {
  const ig = css('themes/index-grid.css')
  expect(ig).toMatch(/\.nav-item:is\(\[aria-current='true'\], \[aria-pressed='true'\]\)[^{]*\{\s*--sel:\s*var\(--accent\);\s*--on-sel:\s*var\(--on-accent\)/)
  expect(ig).not.toMatch(/\.tile\[aria-selected='true'\][^{]*\{[^}]*(--accent|--on-sel)/)
  // review M4: in the shell the tint follows the accent there (a group accent included)
  expect(ig).toMatch(/\[data-theme='index-grid'\] \.shell \{ --sel: color-mix\(in srgb, var\(--accent\) 20%, transparent\); \}/)
  expect(ig).toMatch(/\[data-mode='light'\] \.shell \{ --sel: color-mix\(in srgb, var\(--accent\) 16%, transparent\); \}/)
})

test('P2-003: Construction Grid ticked cards: the checkbox is a header cell and the header makes room for it', () => {
  const cg = css('themes/construction-grid.css')
  expect(cg).toMatch(/\.tile-sel\s*\{\s*width:\s*var\(--grid-cell, 24px\);\s*height:\s*var\(--grid-cell, 24px\)/)
  expect(cg).toMatch(/:is\(\.tiles, \.tiles-lens\) \{ --tile-sel-pad: calc\(var\(--grid-cell, 24px\) \+ var\(--space\) \* 1\.25\); \}/)
  // review M2: the header makes the same room whenever the box shows (ticked, or hover/focus with a mouse), every theme
  const sel = css('selection.css')
  expect(sel).toMatch(/:has\(\.tile-sel input:checked\) \.tile:not\(\.tiles-icon \.tile\) \.tile-h \{ padding-left: var\(--tile-sel-pad, 24px\); \}/)
  expect(sel).toMatch(/@media \(hover: hover\) \{ \.tile:not\(\.tiles-icon \.tile\):is\(:hover, :focus-within\) \.tile-h \{ padding-left: var\(--tile-sel-pad, 24px\); \} \}/)
})

test('P2-002 / P2-046: Construction Grid icon tiles have no header rule or footer rule; titles carry no marker', () => {
  const cg = css('themes/construction-grid.css')
  expect(cg).toMatch(/\.tiles-icon \.tile-h\s*\{[^}]*border:\s*0/)
  expect(cg).toMatch(/\.tiles-icon \.tile-f\s*\{[^}]*border:\s*0/)
  expect(cg).not.toMatch(/\.tile-t::before/)
})

test('P2-036 (Q5): a grid-theme card spans --card-span card columns, clamped to the row', () => {
  const tiles = css('tiles.css')
  expect(tiles).toMatch(/:is\(\[data-grid='faint'\], \[data-grid='visible'\]\) \.tiles:not\(\.tiles-icon\) \.tile\s*\{\s*grid-column:\s*span min\(var\(--card-span, 1\), var\(--span-fit, 3\)\)/)
  expect(tiles).toMatch(/@container \(max-width: \d+px\) \{ \[data-grid='faint'\] \.tiles \{ --span-fit: 1; \} \}/)
  // review M3: the fit follows --cols and --cell (any density, any grid cell) where calc can divide lengths
  expect(tiles).toMatch(/--span-fit: max\(1, round\(down, \(100cqi \+ var\(--cell\)\) \/ \(\(var\(--cols\) \+ 1\) \* var\(--cell\)\), 1\)\)/)
})

test('P2-010: Terminal Yellow folds its tool labels sooner, so the search keeps its width at 1440', () => {
  expect(css('themes/terminal-yellow.css')).toMatch(/@media \(max-width: 1799px\)\s*\{\s*\[data-theme='terminal-yellow'\] \.tools \.lbl \{ display: none; \}/)
})

test('P2-014: Construction Grid welcome steps differ by weight: 1px others, a 5px framed current step', () => {
  const cg = css('themes/construction-grid.css')
  expect(cg).toMatch(/\.hiw \.dots button::before\s*\{[^}]*height:\s*1px/)
  expect(cg).toMatch(/\.hiw \.dots button\[aria-current\]::before\s*\{[^}]*height:\s*5px;[^}]*box-shadow:\s*inset 0 0 0 1px var\(--fg\)/)
})

test('P2-015: CG and TY panel and dialog headings are sentence case', () => {
  for (const f of ['construction-grid', 'terminal-yellow'])
    expect(css(`themes/${f}.css`), f).toMatch(/:is\(\.tp-sec > summary, \.st-h > h3, \.tour-n\)\s*\{[^}]*letter-spacing:\s*0;\s*text-transform:\s*none/)
})

test('P2-072: CN and TY disabled buttons step back to 45% ink', () => {
  for (const f of ['catalog-number', 'terminal-yellow'])
    expect(css(`themes/${f}.css`), f).toMatch(/\.btn:is\(:disabled, \[aria-disabled='true'\]\)\s*\{\s*--off:\s*color-mix\(in srgb, var\(--fg\) 45%, var\(--bg\)\)/)
})

test('P2-001 (review I2, M1): card actions leave the flow only hidden and with a mouse, so shown they never cover the tags', () => {
  const tiles = css('tiles.css')
  const block = /@media \(hover: hover\) \{([\s\S]*?)\n\}/.exec(tiles)?.[1] ?? ''
  expect(block).toMatch(/\.tile:not\(:hover, \[aria-selected='true'\], :focus-within\) \.tile-acts \{ position: absolute;[^}]*pointer-events: none;/)
  // outside that block nothing takes the actions out of flow or off the pointer
  expect(tiles.replace(block, '')).not.toMatch(/\.tile-acts[^{]*\{[^}]*(position: absolute|pointer-events: none)/)
})
