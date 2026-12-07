import { describe, expect, test } from 'vitest'

// Vitest doesn't load CSS: read theme files untyped (see onSel.test.ts).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = (f: string) => fs.readFileSync(`${cwd}/src/ui/theme/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('top bar controls', () => {
  test('density and top-bar buttons share one smaller --btn-h height', () => {
    expect(css('forms.css')).toMatch(/\.top\s*\{\s*--btn-h:\s*28px/)
    expect(css('forms.css')).toMatch(/\.top :is\(\.btn, \.density\)\s*\{\s*height:\s*var\(--btn-h\)/)
    expect(css('themes/terminal-yellow.css')).toMatch(/\.top\s*\{\s*--btn-h:\s*32px/)
    expect(css('themes/terminal-yellow.css')).not.toMatch(/\.top \.btn\s*\{\s*height/)
  })
  test('tools are quiet: borderless ghosts in groups split by hairlines', () => {
    const f = css('forms.css')
    expect(f).toMatch(/\.tools :is\(\.btn:not\(\.pri, \[aria-pressed='true'\]\), \.density\)\s*\{\s*border-color:\s*transparent/)
    expect(f).toMatch(/\.tg \+ \.tg::before\s*\{[^}]*background:\s*var\(--line-3\)/)
    // no theme puts the box back around top-bar tools
    expect(css('themes/terminal-yellow.css')).not.toMatch(/\.top \.density|:is\(\.top, \.gh-acts/)
  })
  test('folding is staged: density label below 1500px, tool labels below 1440px', () => {
    const f = css('forms.css')
    expect(f).toMatch(/@media \(max-width: 1499px\)\s*\{\s*\.density \.lbl\s*\{\s*display:\s*none/)
    expect(f).toMatch(/@media \(max-width: 1439px\)\s*\{\s*\.tools \.lbl\s*\{\s*display:\s*none/)
  })
  test('search shrinks as needed, never forcing the bar past the window (P1-006); status truncates', () => {
    expect(css('layout.css')).toMatch(/\.search\s*\{\s*flex:\s*0 1 420px;\s*min-width:\s*0;/)
    expect(css('themes/terminal-yellow.css')).toMatch(/\.search\s*\{\s*flex-basis:\s*520px/)
    expect(css('layout.css')).toMatch(/\.sync span\s*\{[^}]*text-overflow:\s*ellipsis/)
  })
  test('search focus: one ring on the whole field in both modes, none on the inner input (P1-016)', () => {
    const l = css('layout.css')
    expect(l).toMatch(/\.search:focus-within\s*\{[^}]*outline:\s*2px solid var\(--focus\);\s*outline-offset:\s*2px/)
    expect(l).toMatch(/\.search input:focus-visible\s*\{\s*outline:\s*none;\s*box-shadow:\s*none/)
  })
})

describe('panel grounds bleed to the column edges', () => {
  test('.mh and .ft (group headers too) use negative margin plus --main-x padding', () => {
    expect(css('list.css')).toMatch(/\.main :is\(\.mh, \.ft\)\s*\{\s*margin-inline:\s*calc\(-1 \* var\(--main-x\)\);\s*padding-inline:\s*var\(--main-x\)/)
  })
  test('no theme resets .ft padding-inline', () => {
    for (const f of ['construction-grid', 'index-grid', 'terminal-yellow', 'catalog-number'])
      expect(css(`themes/${f}.css`)).not.toMatch(/\.ft\s*\{[^}]*padding:\s*\d+px 0/)
  })
})
