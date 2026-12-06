import { expect, test } from 'vitest'

// Every rule painting `background: var(--sel)` must be listed in tokens.css's --on-sel group,
// or its text falls back to --fg, which fails on solid --sel grounds (Terminal Yellow dark: 1.37:1).
// Vitest doesn't load CSS (not even ?raw), and the app tsconfig has no node types: read the files untyped.
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readdirSync(p: string): string[]; readFileSync(p: string, e: 'utf8'): string }
const dir = (globalThis as unknown as { process: { cwd(): string } }).process.cwd() + '/src/ui/theme/'
// per-theme files (themes/) count too: a theme may not add an unlisted --sel ground
const files = [...fs.readdirSync(dir), ...fs.readdirSync(dir + 'themes/').map((f) => 'themes/' + f)]
const css = files.filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(dir + f, 'utf8')).join('\n')
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sel: sel.replace(/\/\*[\s\S]*?\*\//g, '').trim(), body }))
const group = rules.find((r) => r.body.includes('--fg: var(--on-sel)'))!
const covered = group.sel.split(',').map((s) => s.trim())
// `.btn:hover` is covered as `.btn:not(.pri, …):hover`; `.mb-i:hover` as `.mb-i:hover:not(:focus)` (focus paints --fg).
const alias: Record<string, string> = { '.btn:hover': '.btn:not(.pri):not(.danger):not(.danger-o):not([aria-pressed=\'true\']):hover', '.mb-i:hover': '.mb-i:hover:not(:focus)' }

/** Split a selector list on top-level commas only (not inside :is(…)). */
const topLevel = (sel: string) => sel.split(/,(?![^(]*\))/).map((s) => s.trim())

test('text on --sel grounds uses --on-sel', () => {
  // plain `var(--sel)` and opaque `linear-gradient(var(--sel), …) …` grounds
  const painted = rules.filter((r) => /background:\s*(linear-gradient\(\s*)?var\(--sel\)/.test(r.body)).flatMap((r) => topLevel(r.sel))
  expect(painted.length).toBeGreaterThan(5)
  // listed itself, or painted inside a listed element (its --on-sel cascades down)
  for (const s of painted) expect(covered.some((c) => c === (alias[s] ?? s) || s.includes(c + ' ') || s.endsWith(' ' + c)), s).toBe(true)
})

test('selected elements draw their own focus ring inset in --on-sel; children use --on-sel', () => {
  const list = (r: { sel: string }) => r.sel.replace(/^:is\(|\)\s*:focus-visible$|\):focus-visible$/g, '').split(',').map((s) => s.trim())
  const own = rules.find((r) => r.sel.startsWith(':is(') && /\):focus-visible$/.test(r.sel))!
  expect(list(own)).toEqual(covered)
  expect(own.body).toMatch(/outline:\s*2px solid var\(--on-sel\)/)
  expect(own.body).toMatch(/outline-offset:\s*-2px/)
  expect(own.body).toMatch(/box-shadow:\s*none/)
  const kids = rules.find((r) => r.sel.startsWith(':is(') && /\)\s+:focus-visible$/.test(r.sel))!
  expect(list(kids)).toEqual(covered)
  expect(group.body).not.toContain('--focus')
})

test('opaque buttons over a selected card or nav item (siblings included) follow the --on-sel rules', () => {
  const ground = rules.find((r) => r.body.includes('linear-gradient(var(--sel), var(--sel)) var(--bg)'))!
  const onGround = ground.sel.split(',').map((s) => s.trim())
  for (const own of ['.row-open', '.row-move', '.grip']) expect(onGround).toContain(`.tile[aria-selected='true'] ${own}`)
  for (const state of ["[aria-current='true']", "[aria-pressed='true']"])
    for (const btn of ['.nav-move', '.nav-opts .btn']) {
      const sel = `.nav-row:has(> .nav-item${state}) ${btn}`
      expect(onGround, sel).toContain(sel)
      expect(covered, sel).toContain(sel) // on-sel text + inset on-sel ring
    }
  // every opaque (--bg) control sitting inside a nav row or a card is listed above
  const opaque = rules.filter((r) => /background:\s*var\(--bg\)/.test(r.body) && /\.(nav-move|nav-opts|row-move|row-open)\b/.test(r.sel))
  expect(opaque.length).toBeGreaterThanOrEqual(2)
})
