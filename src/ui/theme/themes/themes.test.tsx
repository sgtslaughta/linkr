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
