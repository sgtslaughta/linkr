import { describe, expect, test } from 'vitest'

// Vitest doesn't load CSS: read theme files untyped (see onSel.test.ts).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = (f: string) => fs.readFileSync(`${cwd}/src/ui/theme/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('pass 2 shell polish', () => {
  test('the bookmarklet drag tip hides on phones and touch, where there is no bookmarks bar (P2-023)', () => {
    expect(css('capture.css')).toMatch(/@media \(max-width: 639px\), \(pointer: coarse\)\s*\{\s*\.bm-tip-drag\s*\{\s*display:\s*none/)
  })
  test('"Set up" in the tip is underlined like "Don\'t show again" (P2-062)', () => {
    expect(css('capture.css')).toMatch(/\.bm-tip-r a\[href\^='#'\]\s*\{[^}]*text-decoration:\s*underline/)
  })
  test('phone toasts over the library dock at the bottom, never on the banner under the top bar (P2-020)', () => {
    const phone = css('toast.css').split('@media (max-width: 640px)')[1].split('@media')[0]
    expect(phone).toMatch(/^\s*\{\s*\.toasts\s*\{[^}]*left:\s*12px/)
    expect(phone).not.toMatch(/(^|\})\s*\.toasts\s*\{[^}]*top:/)
    expect(phone).toMatch(/dialog \.toasts\s*\{[^}]*top:\s*64px/)
  })
})
