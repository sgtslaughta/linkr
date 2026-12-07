import { expect, test } from 'vitest'
import { BUILTINS } from '../../theme/builtins'
import { contrast } from '../../theme/contrast'

// Vitest does not load CSS sources: read forms.css as text (no node types in the app tsconfig).
async function formsCss() {
  const fsMod = 'node:fs'
  const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
  return fs.readFileSync((globalThis as unknown as { process: { cwd(): string } }).process.cwd() + '/src/ui/theme/forms.css', 'utf8')
}

// The arrival form's outline is the accent, or --fg where the accent is under 3:1 on --bg. forms.css lists those.
test('the arrival outline keeps 3:1 against the ground in every built-in theme and mode', async () => {
  const css = await formsCss()
  const weak: string[] = []
  for (const t of Object.values(BUILTINS))
    for (const mode of ['light', 'dark'] as const) {
      const tk = t[mode]
      if (contrast(tk.accent, tk.bg) < 3) {
        weak.push(`${t.id}/${mode}`)
        expect(contrast(tk.fg, tk.bg)).toBeGreaterThanOrEqual(3)
      }
    }
  expect(weak.sort()).toEqual(['index-grid/light', 'terminal-yellow/light'])
  expect(css).toMatch(/:is\([^)]*'index-grid'[^)]*'terminal-yellow'[^)]*\)\[data-mode='light'\] \.sheet\.attn \{ outline-color: var\(--fg\)/)
})

test('the arrival pulse grows inward, so it shows on a sheet flush with the screen edge', async () => {
  const css = await formsCss()
  expect(css).toMatch(/@keyframes attn-ring \{[^}]*outline-offset: -8px/)
  expect(css).not.toMatch(/attn-ring[^}]*outline-color/)
})

test('on a phone the arrival form hides passing toasts but not errors or warnings', async () => {
  const fsMod = 'node:fs'
  const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
  const toast = fs.readFileSync((globalThis as unknown as { process: { cwd(): string } }).process.cwd() + '/src/ui/theme/toast.css', 'utf8')
  expect(toast).toMatch(/max-width: 640px\) \{\s*body:has\(\.sheet\.attn\) \.toast:not\(\[data-kind='error'\], \[data-kind='warn'\]\) \{ display: none; \}/)
})
