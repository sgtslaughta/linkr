import { describe, expect, test } from 'vitest'

// Pass-1 layout fixes that jsdom can't lay out: assert the rules (see onSel.test.ts for reading CSS).
// The real-browser check is scripts/check-reflow.mjs (scrollWidth <= innerWidth on every surface at 390px).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = (f: string) => fs.readFileSync(`${cwd}/src/ui/theme/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('cards', () => {
  const t = css('tiles.css')
  test('Construction Grid: comfortable and compact cards are 7 cells wide, 4 a row in the mockup column (P1-012)', () => {
    expect(t).toMatch(/\[data-grid='visible'\] \.tiles:not\(\.tiles-icon, \[data-density='spacious'\]\)\s*\{\s*--cols:\s*7;/)
  })
  test('icon cards: small tiles at every density, the glyph scales, whole words (P1-029, P1-139)', () => {
    const at = (re: RegExp) => t.search(re)
    // after the density widths, so it wins on order at equal specificity
    expect(at(/\.tiles\.tiles-icon\s*\{\s*--tile-w:\s*140px/)).toBeGreaterThan(at(/\.tiles\[data-density='spacious'\]\s*\{\s*--tile-w/))
    expect(t).toMatch(/\.tiles-icon \.tile \.fav\s*\{\s*width:\s*36%/)
    expect(t).toMatch(/\.tiles-icon \.tile-t\s*\{[^}]*overflow-wrap:\s*normal;\s*text-wrap:\s*balance/)
  })
  test('comfortable media: a 4:1 banner; band in compact; grid rows grow for the banner', () => {
    const t = css('tiles.css')
    expect(t).toMatch(/\.tiles\[data-density='comfortable'\] \.tile-media \{ aspect-ratio: 4 \/ 1; \}/)
    expect(t).toMatch(/\.tile > \.row-cell > \.tile-band \{ position: absolute; inset: 0 auto 0 0; grid-area: auto;/)
    expect(t).toMatch(/\.tiles\[data-density='comfortable'\]\[data-previews\] \{ --rows: 9; \}/)
  })

  test('grid rows: the description takes the room the row leaves, in whole lines; the footer is never cut', () => {
    const g = String.raw`:is\(\[data-grid='faint'\], \[data-grid='visible'\]\) \.tiles:not\(\.tiles-icon, \[data-density='spacious'\]\) \.tile-desc`
    // rows grow past their cells only when the rest of a card can't fit
    expect(t).toMatch(/grid-auto-rows: minmax\(calc\(var\(--rows\) \* var\(--cell\)\), auto\);/)
    expect(t).toMatch(new RegExp(`${g} \\{[^}]*flex: 1 1 0;[^}]*min-height: 0;[^}]*container-type: size;`))
    expect(t).toMatch(new RegExp(`@container \\(max-height: 35\\.98px\\) \\{\\s*${g} > span \\{ -webkit-line-clamp: 1; \\}`))
    expect(t).not.toMatch(/round\(down, 100cqh/)
    expect(t).toMatch(new RegExp(`@container \\(max-height: 17\\.98px\\) \\{\\s*${g} > span \\{ display: none; \\}`))
  })
  test('a chip wider than its card or cell ends in an ellipsis, never mid-word (P1-031)', () => {
    expect(t).toMatch(/:is\(\.tile, \.dt-tags\) \.tags > \.chip\s*\{\s*display:\s*inline-block;\s*overflow:\s*hidden;\s*text-overflow:\s*ellipsis/)
    expect(t).toMatch(/:is\(\.tile, \.dt-tags\) \.tags > \.tag\s*\{\s*display:\s*inline-block;\s*overflow:\s*hidden;\s*text-overflow:\s*ellipsis/)
  })
})

describe('nav', () => {
  test('phones keep the focused row\'s count: the hover/focus hide is overridden at equal specificity (P2-054)', () => {
    const d = css('dnd.css')
    const hide = d.search(/\.nav-row:focus-within \.count\s*\{\s*visibility:\s*hidden/)
    const show = d.search(/\.nav-row:is\(\*, :hover, :focus-within\) \.count\s*\{\s*visibility:\s*visible/)
    expect(hide).toBeGreaterThan(-1)
    expect(show).toBeGreaterThan(hide)
  })
})

describe('CG count plane (P2-008, review p2T minor 1)', () => {
  const h = css('header.css')
  test('4+ digit counts: the title keeps 9ch before it truncates, the tally never shrinks, both scoped to 4+ digits', () => {
    expect(h).toMatch(/\.gh-plane:has\([^)]*data-digits='4'[^{]*:is\(\.gh-h1, \.tm-hw\)\s*\{\s*flex: 1 1 9ch;\s*min-width: 0/)
    expect(h).toMatch(/\.gh-plane:has\([^)]*data-digits='4'[^{]*\.gh-tally\s*\{\s*flex: none/)
    expect(h).not.toMatch(/(^|\n)\s*\.gh-plane \.gh-tally\s*\{\s*flex: none/)
  })
})

describe('views', () => {
  test('table: small phones fold Type, so the title keeps its room (P1-032)', () => {
    expect(css('table.css')).toMatch(/@media \(max-width: 599px\)\s*\{\s*\.dt :is\(\.dt-c-type, \.dt-type\)\s*\{\s*display:\s*none/)
  })
  test('Construction Grid lens labels take the cards\' gutter (P1-039)', () => {
    const v = css('views.css')
    expect(v).toMatch(/\[data-theme='construction-grid'\] \.tiles-lens \.bucket-h\s*\{\s*padding-inline:\s*var\(--grid-cell, 24px\)/)
    expect(v).toMatch(/@container \(max-width: 400px\)\s*\{\s*\[data-theme='construction-grid'\] \.tiles-lens \.bucket-h\s*\{\s*padding-inline:\s*var\(--main-x\)/)
  })
})

describe('drawer, dialogs and sheets', () => {
  test('the drawer scrim is the modal backdrop token (P1-051)', () => {
    expect(css('layout.css')).toMatch(/\.scrim\.open\s*\{[^}]*background:\s*var\(--scrim\)/)
    expect(css('slots.css')).toMatch(/\.scrim\.open\s*\{[^}]*background:\s*var\(--scrim\)/)
  })
  test('auto-group: on a phone the Scope options stack (P1-092)', () => {
    const a = css('autogroup.css')
    expect(a).toMatch(/\.ag\s*\{[^}]*container-type:\s*inline-size/)
    expect(a).toMatch(/@container \(max-width: 400px\)\s*\{\s*\.ag-f:first-child \.seg\s*\{\s*display:\s*flex;\s*flex-direction:\s*column/)
  })
  test('wizard footer: sticky at every width, covering the dialog body\'s bottom padding (P1-099)', () => {
    const s = css('sources.css')
    expect(s).toMatch(/\.wz-f\s*\{[^}]*position:\s*sticky;\s*bottom:\s*0;[^}]*background:\s*var\(--bg\)/)
    expect(s).toMatch(/\.modal-b \.wz-f\s*\{[^}]*bottom:\s*calc\(-1 \* var\(--pb\)\);\s*margin-bottom:\s*calc\(-1 \* var\(--pb\)\);\s*padding-bottom:\s*var\(--pb\)/)
    expect(s).not.toMatch(/@media[^{]*\{[^@]*\.wz-f\s*\{\s*position:\s*sticky/) // not phones only
  })
  test('palette: a full-screen sheet on phones (P1-078)', () => {
    expect(css('palette.css')).toMatch(/@media \(max-width: 767px\)\s*\{\s*\.modal\.palette\s*\{[^}]*height:\s*100dvh;/)
  })
})
