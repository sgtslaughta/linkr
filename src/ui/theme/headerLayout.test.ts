import { describe, expect, test } from 'vitest'

// Vitest doesn't load CSS: read theme files untyped (see onSel.test.ts).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = (f: string) => fs.readFileSync(`${cwd}/src/ui/theme/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('group header with a long title', () => {
  const h = css('header.css')
  test('the title clamps to two lines (its full text is the tooltip, GroupHeader.tsx)', () => {
    expect(h).toMatch(/\.gh-h1\s*\{[^}]*-webkit-line-clamp:\s*2;[^}]*line-clamp:\s*2/)
  })
  test('the actions move below the title, then wrap inside the column: the view tools never run under the detail pane', () => {
    expect(h).toMatch(/\.gh-acts\s*\{[^}]*flex-wrap:\s*wrap/)
    expect(h).toMatch(/\.gh-plain \.gh-acts\s*\{[^}]*flex:\s*0 1 auto[^}]*min-width:\s*0[^}]*margin-left:\s*auto/)
    expect(h).toMatch(/\.gh-plain \.gh-h1\s*\{[^}]*flex:\s*0 1 auto/)
    expect(css('views.css')).not.toMatch(/\.gh-acts:has\(\.mh-tools\)\s*\{\s*flex:\s*1/)
  })
  test('narrow lists let the actions wrap inside (nothing scrolls sideways at 390px, P1-001)', () => {
    const v = css('views.css')
    // in views.css itself: a header.css override loses to it on source order (the P1-001 bug)
    expect(v).toMatch(/\.mh-tools\s*\{[^}]*flex-wrap:\s*wrap[^}]*min-width:\s*0[^}]*max-width:\s*100%/)
    expect(v).not.toMatch(/\.mh-tools\s*\{[^}]*nowrap/)
    expect(v).toMatch(/\.vs\s*\{[^}]*flex:\s*none[^}]*max-width:\s*100%/)
    expect(v).toMatch(/\.lens-l\s*\{[^}]*white-space:\s*nowrap/) // "Group by" stays on one line
  })
})
