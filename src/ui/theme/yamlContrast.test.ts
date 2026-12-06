import { describe, expect, it } from 'vitest'
import { BUILTINS } from '../../theme/builtins'
import { contrast } from '../../theme/contrast'
import type { ThemeId } from '../../theme/types'
import { SYNTAX } from '../yamlEditorSetup'

// Vitest doesn't load CSS: read forms.css untyped (see onSel.test.ts).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = fs.readFileSync(cwd + '/src/ui/theme/forms.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const block = (sel: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, s]) => s.trim() === sel)?.[2] ?? ''
const codeVars = (sel: string) => Object.fromEntries([...block(sel).matchAll(/(--code-[a-z]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
const MODES = { dark: codeVars(":root,\n[data-mode='dark']"), light: codeVars("[data-mode='light']") }
/** var(--fg-3) -> fg3 */
const tokenKey = (v: string) => v.slice(6, -1).replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())

describe('YAML syntax colours', () => {
  it('every token kind has its own colour', () => {
    const colours = Object.values(SYNTAX)
    expect(new Set(colours).size).toBe(colours.length)
    for (const c of colours) expect(c).toMatch(/^var\(--[a-z0-9-]+\)$/)
  })
  for (const id of Object.keys(BUILTINS) as ThemeId[]) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${id} ${mode}: each colour >= 4.5 on the editor ground`, () => {
        const t = BUILTINS[id][mode] as unknown as Record<string, string>
        for (const [kind, v] of Object.entries(SYNTAX)) {
          const name = v.slice(4, -1)
          const value = name.startsWith('--code-') ? MODES[mode][name] : t[tokenKey(v)]
          expect(value, `${kind} ${name}`).toBeTruthy()
          // the editor paints var(--bg); the panel behind it is --surface
          for (const g of ['bg', 'surface']) expect(contrast(value, t[g]), `${kind} on ${g}`).toBeGreaterThanOrEqual(4.5)
        }
      })
    }
  }
})
