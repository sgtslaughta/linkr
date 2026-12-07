// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { BUILTINS } from '../../theme/builtins'
import { contrast } from '../../theme/contrast'
import type { ThemeId } from '../../theme/types'

const fsMod = 'node:fs' // app tsconfig has no node types: read untyped, like onSel.test.ts
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = (f: string) => fs.readFileSync(`${cwd}/src/ui/theme/${f}`, 'utf8')
const tokens = css('tokens.css').replace(/\/\*[\s\S]*?\*\//g, '')
const group = tokens.match(/([^{}]+)\{[^{}]*--fg:\s*var\(--on-sel\)/)![1]

/** Top-level comma split (not inside parentheses). */
const split = (s: string) => s.split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean)

test('the non-primary hover never matches a pressed button; hover paints no --sel ground (T1)', () => {
  document.body.innerHTML = `<button class="btn" aria-pressed="true">YAML</button>`
  const btn = document.querySelector('.btn')!
  const hover = tokens.match(/(\.btn:not\([^{]*\):hover)\s*\{\s*background:\s*var\(--hover\)/)![1]
  // jsdom has no hover state: match the selector as if the pointer were over it
  expect(btn.matches(hover.replace(/:hover$/, ''))).toBe(false)
  btn.removeAttribute('aria-pressed')
  expect(btn.matches(hover.replace(/:hover$/, ''))).toBe(true) // sanity: an unpressed button still matches
  expect(split(group).filter((s) => s.endsWith(':hover'))).toEqual([])
})

test('pressed button has an explicit hover and stays AA in every built-in', () => {
  expect(css('forms.css')).toMatch(/\.btn\[aria-pressed='true'\]:hover\s*\{/)
  for (const id of Object.keys(BUILTINS) as ThemeId[])
    for (const mode of ['light', 'dark'] as const) {
      const t = BUILTINS[id][mode]
      expect(contrast(t.bg, t.fg), `${id} ${mode}`).toBeGreaterThanOrEqual(4.5)
    }
})
