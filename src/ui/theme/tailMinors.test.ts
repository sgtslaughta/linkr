import { describe, expect, test } from 'vitest'

// Pass-1 review B minors, asserted on the rules (jsdom lays nothing out); see layoutPolish.test.ts.
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = (f: string) => fs.readFileSync(`${cwd}/src/ui/theme/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('review B minors', () => {
  test.each(['construction-grid', 'terminal-yellow'])('%s: code uses a picked mono (--mono-code), else JetBrains Mono', (t) => {
    expect(css(`themes/${t}.css`)).toMatch(/:is\(code, kbd, samp, pre, \.code, \.yaml-err, \.cm-editor\) \{ --mono: var\(--mono-code, 'JetBrains Mono', ui-monospace, monospace\); \}/)
  })
  test('forced colors: the import / export radios are native again (the drawn dot would vanish)', () => {
    expect(css('importExport.css')).toMatch(/@media \(forced-colors: active\)\s*\{\s*\.choice-row input\[type='radio'\]\s*\{\s*appearance: auto;/)
  })
  test('Catalog Number: an active nav count of 0 stays quiet, not accent red (P1-085)', () => {
    expect(css('themes/catalog-number.css')).toMatch(/\.nav-item:is\(\[aria-current='true'\], \[aria-pressed='true'\]\) \.count:not\(\[data-zero\]\) \{ color: var\(--cn-ink\)/)
  })
  test('Start sections: the bottom edge fades while more is below (P1-034)', () => {
    expect(css('start.css')).toMatch(/@supports \(animation-timeline: scroll\(\)\)\s*\{\s*\.start\s*\{\s*mask-image:[^}]*--nav-fade-b[^}]*animation-timeline: scroll\(self\)/)
  })
  test('the table selection cell sits middle, so a short row is not grown by the font descent (review I1)', () => {
    expect(css('dnd.css')).toMatch(/\.dt-sel-in \{[^}]*vertical-align: middle;/)
  })
  test('the dark-mode favicon plate is only for a raster icon that shows (img:not([hidden]))', () => {
    expect(css('list.css')).toMatch(/\[data-mode='dark'\] :is\(\.fav, \.pal-fav\):has\(> img:not\(\[hidden\]\)\)\s*\{/)
  })
})
