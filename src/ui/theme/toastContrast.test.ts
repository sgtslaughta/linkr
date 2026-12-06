import { describe, expect, it } from 'vitest'
import { BUILTINS } from '../../theme/builtins'
import { contrast } from '../../theme/contrast'
import type { ThemeId } from '../../theme/types'
import { KIND_COLOR } from '../kit/toastStore'

// Vitest doesn't load CSS: read toast.css + forms.css untyped (see yamlContrast.test.ts).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = ['toast', 'forms'].map((f) => fs.readFileSync(`${cwd}/src/ui/theme/${f}.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n')
const vars = (sel: string) =>
  Object.fromEntries(
    [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, s]) => s.trim() === sel)
      .flatMap(([, , body]) => [...body.matchAll(/(--[a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])),
  )
const MODES = { dark: vars(":root,\n[data-mode='dark']"), light: vars("[data-mode='light']") }
const tokenKey = (name: string) => name.slice(2).replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())

describe('toast kind colours', () => {
  for (const id of Object.keys(BUILTINS) as ThemeId[]) {
    for (const mode of ['light', 'dark'] as const) {
      it(`${id} ${mode}: text >= 4.5 and each kind icon >= 3 on the toast ground`, () => {
        const t = BUILTINS[id][mode] as unknown as Record<string, string>
        expect(contrast(t.fg, t.bg)).toBeGreaterThanOrEqual(4.5)
        for (const [kind, v] of Object.entries(KIND_COLOR)) {
          const name = v.slice(4, -1)
          const value = MODES[mode][name] ?? t[tokenKey(name)]
          expect(value, `${kind} ${name}`).toBeTruthy()
          expect(contrast(value, t.bg), kind).toBeGreaterThanOrEqual(3)
        }
      })
    }
  }
})
