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
