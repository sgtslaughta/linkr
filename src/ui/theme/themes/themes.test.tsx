import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { SAMPLE } from '../../../sample'
import { useLibrary } from '../../../store/library'
import { BUILTINS } from '../../../theme/builtins'
import { contrast } from '../../../theme/contrast'
import type { ThemeId } from '../../../theme/types'
import { Shell } from '../../Shell'

// Vitest doesn't load CSS: read theme files untyped (see onSel.test.ts).
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const themeCss = (id: ThemeId) => fs.readFileSync(`${cwd}/src/ui/theme/themes/${id}.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

const dev = SAMPLE.groups.find((g) => g.name === 'Dev')!
const rustStd = dev.links.find((l) => l.title === 'Rust std docs')!

/** Shell under ?theme=<id>&mode=<mode>, with Dev open and Rust std docs selected. Returns the detail panel. */
function renderShell(theme: ThemeId, mode: 'light' | 'dark' = 'dark') {
  window.history.replaceState(null, '', `/?theme=${theme}&mode=${mode}`)
  act(() => useLibrary.getState().select({ groupId: dev.id, linkId: rustStd.id }))
  render(<Shell />)
  return screen.getByRole('complementary', { name: 'Link detail' })
}

beforeEach(() => {
  localStorage.clear()
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
})
afterEach(() => window.history.replaceState(null, '', '/'))

describe('catalog-number', () => {
  test('detail panel shows the pulse plot', () => {
    const detail = renderShell('catalog-number')
    expect(document.documentElement.dataset.theme).toBe('catalog-number')
    const plot = detail.querySelector('svg[data-plot="pulse"]')
    expect(plot).toHaveAttribute('role', 'img')
    expect(plot?.getAttribute('aria-label')).toMatch(/^Links added per month, last 12 months: /)
  })
  test('other themes have no pulse plot', () => {
    const detail = renderShell('index-grid')
    expect(detail.querySelector('svg[data-plot="pulse"]')).toBeNull()
  })
  test('rows dim to --fg-3 except the selected one', () => {
    expect(themeCss('catalog-number')).toMatch(/\.row:not\(\[aria-selected='true'\]\)\s*\{[^}]*color:\s*var\(--fg-3\)/)
  })
  test('YAML and Trash shells keep their own columns', () => {
    // every catalog-number rule that sets the shell's columns must skip the YAML and Trash states
    const sels = [...themeCss('catalog-number').matchAll(/([^{}]+)\{([^{}]*grid-template-columns[^{}]*)\}/g)]
      .flatMap(([, s]) => s.split(','))
      .map((s) => s.trim())
      .filter((s) => /\.shell\b/.test(s))
    expect(sels.length).toBeGreaterThan(0)
    document.documentElement.dataset.theme = 'catalog-number'
    const shell = document.body.appendChild(document.createElement('div'))
    for (const cls of ['shell', 'shell with-yaml', 'shell no-detail']) {
      shell.className = cls
      for (const s of sels) expect(shell.matches(s), `${s} vs .${cls}`).toBe(cls === 'shell')
    }
    shell.remove()
  })
  for (const mode of ['light', 'dark'] as const) {
    test(`${mode}: dimmed row text keeps 4.5:1, focus ring 3:1`, () => {
      const t = BUILTINS['catalog-number'][mode]
      expect(contrast(t.fg3, t.bg)).toBeGreaterThanOrEqual(4.5)
      // light backs the ring with --fg (tokens.css); dark draws --focus straight on the ground
      expect(mode === 'light' ? contrast(t.fg, t.bg) : contrast(t.focus, t.bg)).toBeGreaterThanOrEqual(3)
    })
  }
})

describe('construction-grid', () => {
  const live = (g: typeof dev): number => g.links.filter((l) => !l.archived).length + g.groups.reduce((n, s) => n + live(s), 0)
  const css = () => themeCss('construction-grid')
  /** color-mix(in srgb, a w, b) */
  const mix = (a: string, b: string, w: number) =>
    '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * w + parseInt(b.slice(i, i + 2), 16) * (1 - w)).toString(16).padStart(2, '0')).join('')
  /** rgba(r,g,b,a) composited over a hex ground */
  const over = (rgba: string, bg: string) => {
    const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number)
    return mix('#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''), bg, a)
  }

  test('visible grid, tile cards, header plane counts the group in cells', () => {
    renderShell('construction-grid', 'light')
    const html = document.documentElement
    expect([html.dataset.grid, html.dataset.cardStyle]).toEqual(['visible', 'tile'])
    expect(document.querySelector(`.gh-plane [role="img"][aria-label="${live(dev)}"]`)).not.toBeNull()
  })
  // Needs LinkTiles (plan Task 10): LinkList still renders .row for cardStyle 'tile'.
  test.todo('list renders li.tile elements, not .row')
  test.todo('subgroup labels render as .sub boxes between tile groups')

  test('tiles snap to the grid: 7×4 cells, gap and padding one cell', () => {
    expect(css()).toMatch(/\.tile\s*\{[^}]*width:\s*calc\(7 \* var\(--grid-cell[^}]*height:\s*calc\(4 \* var\(--grid-cell/)
    expect(css()).toMatch(/\.tiles\s*\{[^}]*gap:\s*var\(--grid-cell[^}]*padding:\s*var\(--grid-cell/)
  })
  test('selected tile is --sel; active nav item is accent text with an 8px marker', () => {
    expect(css()).toMatch(/\.tile\[aria-selected='true'\]\s*\{[^}]*background:\s*var\(--sel\)/)
    expect(css()).toMatch(/\.nav-item\[aria-current='true'\][^{]*\{[^}]*color:\s*var\(--cg-active, var\(--accent\)\)/)
    expect(css()).toMatch(/\[data-mode='dark'\] \.nav\s*\{\s*--cg-active:\s*color-mix\(in srgb, var\(--accent\) 60%, var\(--fg\)\)/)
    expect(css()).toMatch(/::before\s*\{[^}]*width:\s*8px;[^}]*height:\s*8px;[^}]*background:\s*var\(--marker\)/)
  })
  test('buttons on the active nav row stay plain (--bg / --fg): the item has no --sel fill', () => {
    const m = css().match(/([^{}]*\.nav-move[^{}]*)\{([^}]*)\}/)!
    expect(m[1]).toMatch(/\.nav-row:has\(> \.nav-item:is\(\[aria-current='true'\], \[aria-pressed='true'\]\)\)/)
    expect(m[1]).toContain('.nav-opts .btn')
    for (const d of [/background:\s*var\(--bg\)/, /border-color:\s*var\(--line-3\)/, /--fg:\s*inherit/, /color:\s*var\(--fg\)/]) expect(m[2]).toMatch(d)
  })
  test('detail rows are 48px with hairlines', () => {
    expect(css()).toMatch(/\.detail :is\(dt, dd\)\s*\{[^}]*min-height:\s*48px[^}]*border-bottom:\s*1px solid var\(--line\)/)
  })
  test('shell columns leave the YAML and Trash layouts alone', () => {
    for (const m of css().matchAll(/([^{}]*\.shell[^{}]*)\{[^}]*grid-template-columns/g)) expect(m[1]).toContain(':not(.with-yaml):not(.no-detail)')
  })
  for (const mode of ['light', 'dark'] as const) {
    test(`${mode}: accent text and on-sel/on-accent 4.5:1; hairlines, marker, focus 3:1`, () => {
      const t = BUILTINS['construction-grid'][mode]
      const active = mode === 'dark' ? mix(t.accent, t.fg, 0.6) : t.accent
      expect(contrast(active, t.bg)).toBeGreaterThanOrEqual(4.5) // active nav item
      expect(contrast(active, over(t.hover, t.bg))).toBeGreaterThanOrEqual(4.5) // …hovered
      expect(contrast(t.onSel, t.sel)).toBeGreaterThanOrEqual(4.5) // selected tile
      expect(contrast(t.onAccent, t.accent)).toBeGreaterThanOrEqual(4.5) // plane, primary button
      for (const c of [t.fg2, t.fg3]) expect(contrast(c, t.bg)).toBeGreaterThanOrEqual(4.5)
      for (const c of [t.line, t.marker, t.focus]) expect(contrast(c, t.bg)).toBeGreaterThanOrEqual(3)
    })
  }
})

describe('index-grid', () => {
  test('faint dot grid, monumental count, accent only on the active path, LR- number in detail', () => {
    const detail = renderShell('index-grid')
    const html = document.documentElement
    expect(html.dataset.grid).toBe('faint')
    expect(html.dataset.accentRule).toBe('active-path-only')
    expect(document.querySelector('.gh-mono .gh-count')?.textContent).toMatch(/^\d+$/)
    // the nav marks the active path with aria-current (painted --sel / --on-sel), not an `on` class
    const current = [...document.querySelectorAll('.nav-item[aria-current="true"]')]
    expect(current.map((e) => e.querySelector('.name')?.textContent)).toEqual(['Dev'])
    expect(detail.querySelector('.short-detail')?.textContent).toBe('LR-RS')
  })
  test('css: rows veil the dots, 44px mono detail number, accent brand square', () => {
    const css = themeCss('index-grid')
    expect(css).toMatch(/--row-veil:\s*color-mix\(in srgb, var\(--bg\) 86%, transparent\)/)
    expect(css).toMatch(/\.row\s*\{[^}]*background-color:\s*var\(--row-veil\)/)
    expect(css).toMatch(/\.short-detail\s*\{[^}]*font:\s*700 44px\/1 var\(--mono\)/)
    expect(css).toMatch(/\.brand::before\s*\{[^}]*background:\s*var\(--accent\)/)
    // orange fails 3:1 on light paper (2.9:1): the light detail number is --fg, accent stays its underline
    expect(css).toMatch(/\[data-mode='light'\]\s*\.short-detail\s*\{[^}]*color:\s*var\(--fg\)/)
  })
  for (const mode of ['light', 'dark'] as const) {
    test(`${mode}: text 4.5:1, accent number / focus / control borders 3:1`, () => {
      const t = BUILTINS['index-grid'][mode]
      expect(t.bg).toBe(mode === 'dark' ? '#0E0E0E' : '#F2F1EC')
      for (const c of [t.fg, t.fg2, t.fg3]) expect(contrast(c, t.bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.onSel, t.sel)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(mode === 'dark' ? t.accent : t.fg, t.bg)).toBeGreaterThanOrEqual(3) // 44px detail number
      expect(contrast(t.focus, t.bg)).toBeGreaterThanOrEqual(4.5) // ring, and the detail URL text
      expect(contrast(t.line3, t.bg)).toBeGreaterThanOrEqual(3)
    })
  }
})
