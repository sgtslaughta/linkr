import { expect, test } from 'vitest'

// Under a background (html[data-bg]) panel grounds are mixed from --surface (slots.css). A rule that
// re-grounds a panel by remapping --bg (Terminal Yellow's nav: --bg: var(--nav), --fg: var(--on-nav))
// must remap --surface with it, or its --on-nav text lands on the page --surface (white on white).
// Vitest doesn't load CSS and the app tsconfig has no node types: read the files untyped (as onSel.test).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readdirSync(p: string): string[]; readFileSync(p: string, e: 'utf8'): string }
const dir = (globalThis as unknown as { process: { cwd(): string } }).process.cwd() + '/src/ui/theme/'
const files = [...fs.readdirSync(dir), ...fs.readdirSync(dir + 'themes/').map((f) => 'themes/' + f)].filter((f) => f.endsWith('.css'))
const css = files.map((f) => fs.readFileSync(dir + f, 'utf8')).join('\n')
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sel: sel.replace(/\/\*[\s\S]*?\*\//g, '').trim(), body }))

test('panels that remap --bg also remap --surface', () => {
  const remaps = rules.filter((r) => /(^|[;\s])--bg:/.test(r.body) && /\.(nav|top|detail|main)\b/.test(r.sel))
  expect(remaps.length).toBeGreaterThan(0) // Terminal Yellow's nav
  for (const r of remaps) expect(r.body, r.sel).toMatch(/--surface:/)
})

test('the data-bg ground covers the main column, so no text sits on the raw image', () => {
  const ground = rules.find((r) => r.sel.startsWith(':root[data-bg]') && r.body.includes('var(--surface-alpha)') && !r.sel.includes('floating'))!
  for (const c of ['.top', '.nav', '.detail', '.main', '.yaml', '.banner']) expect(ground.sel).toContain(c)
  const blur = rules.filter((r) => r.sel.startsWith(':root[data-bg]') && r.body.includes('backdrop-filter'))
  for (const r of blur) expect(r.sel, 'no per-row blur').not.toMatch(/\.(row|tile)\b/)
})
