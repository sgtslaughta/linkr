import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { SAMPLE } from '../../../sample'
import { useLibrary } from '../../../store/library'
import { BUILTINS } from '../../../theme/builtins'
import { contrast, flatten } from '../../../theme/contrast'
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
  test('a link detail has no stats card', () => {
    const detail = renderShell('catalog-number')
    expect(document.documentElement.dataset.theme).toBe('catalog-number')
    expect(within(detail).queryByRole('region', { name: 'Library stats' })).toBeNull()
  })
  test('card meta (domain, type, dates) dims to --fg-3 except on the selected card', () => {
    expect(themeCss('catalog-number')).toMatch(/\.tile:not\(\[aria-selected='true'\]\) :is\(\.tile-dom, \.tile-ty, \.tile-dates\)\s*\{[^}]*color:\s*var\(--fg-3\)/)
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

describe('terminal-yellow', () => {
  const css = () => themeCss('terminal-yellow')
  /** color-mix(in srgb, c p%, ground) is c at alpha p over the ground: contrast() composites rgba. */
  const mix = (hex: string, p: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${p})`

  test('rows show gate codes and pictograms; header is a sign band of subgroup channels', () => {
    renderShell('terminal-yellow', 'light')
    const rows = within(screen.getByRole('grid')).getAllByRole('row')
    expect(rows.find((r) => r.textContent?.includes('Rust std docs'))?.querySelector('.short-gate-code')).toHaveTextContent(/^RS$/)
    for (const r of rows) expect(r.querySelector('[data-pictogram]')).not.toBeNull()
    const band = document.querySelector<HTMLElement>('.sign-band')!
    for (const name of ['Rust', 'Frontend', 'Infra']) expect(within(band).getByRole('button', { name: new RegExp(`^${name}`) })).toBeInTheDocument()
    expect(document.documentElement.getAttribute('style')?.replace(/\s/g, '')).toContain('--nav:#1E1E1E')
  })
  test('dark: nav ground is #000', () => {
    renderShell('terminal-yellow', 'dark')
    expect(document.documentElement.getAttribute('style')?.replace(/\s/g, '')).toContain('--nav:#000000')
  })
  test('only the selected row\'s Open button is a Tab stop', () => {
    renderShell('terminal-yellow', 'light')
    const opens = [...document.querySelectorAll<HTMLButtonElement>('.row-open')]
    expect(opens.length).toBeGreaterThan(1)
    for (const b of opens) expect(b.tabIndex).toBe(b.closest('[aria-selected="true"]') ? 0 : -1)
  })
  test('white sheet, yellow-rule cards in both modes; the brand strip is opaque over the scrolling nav', () => {
    expect(css()).not.toMatch(/data-mode/)
    expect(css()).toMatch(/\.main\s*\{[^}]*background:\s*var\(--surface\)/)
    expect(css()).toMatch(/\.tile\s*\{[^}]*border-top:\s*6px solid var\(--accent\)/)
    expect(css()).toMatch(/\.brand\s*\{[^}]*background:\s*var\(--nav\)/)
  })
  test('nav paints --nav full height, its text re-mapped to --on-nav', () => {
    expect(css()).toMatch(/\.nav\s*\{[^}]*--bg:\s*var\(--nav\)[^}]*--fg:\s*var\(--on-nav\)/)
    expect(css()).toMatch(/\.nav\s*\{[^}]*grid-area:\s*1\s*\/\s*1\s*\/\s*-1/)
  })
  test('gate codes are 34px/900; selected cards and table rows keep the black pictogram; cards carry an Open button', () => {
    expect(css()).toMatch(/\.short-gate-code[^{]*\{[^}]*font:\s*900 34px/)
    expect(css()).toMatch(/\.dt-row\[aria-selected='true'\] \.fav\.picto\s*\{[^}]*background:\s*var\(--picto-bg\)/)
    expect(css()).toMatch(/\.tile\[aria-selected='true'\] \.fav\.picto\s*\{[^}]*background:\s*var\(--picto-bg\)/)
    expect(css()).toMatch(/\.row-open::after\s*\{[^}]*content:\s*'Open'/)
  })
  test('::selection reads --fg on --bg (the shared --focus ground is ~3.9:1 in light)', () => {
    expect(css()).toMatch(/::selection\s*\{\s*background:\s*var\(--fg\);\s*color:\s*var\(--bg\)/)
  })
  for (const mode of ['light', 'dark'] as const) {
    test(`${mode}: text 4.5:1, borders and focus 3:1, nav included`, () => {
      const t = BUILTINS['terminal-yellow'][mode]
      for (const g of [t.bg, t.surface]) {
        expect(contrast(t.fg3, g)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(t.line3, g)).toBeGreaterThanOrEqual(3)
        expect(contrast(t.focus, g)).toBeGreaterThanOrEqual(3)
      }
      expect(contrast(t.bg, t.fg)).toBeGreaterThanOrEqual(4.5) // ::selection
      expect(contrast(t.onSel, t.sel)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.onAccent, t.accent)).toBeGreaterThanOrEqual(4.5)
      // nav: --fg-3 is --on-nav at 70%, --line-3 at 55%; rings in --focus, the current item marked in --accent
      expect(css()).toContain('--fg-3: color-mix(in srgb, var(--on-nav) 70%, var(--nav))')
      expect(css()).toContain('--line-3: color-mix(in srgb, var(--on-nav) 55%, var(--nav))')
      expect(contrast(mix(t.onNav, 0.7), t.nav)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(mix(t.onNav, 0.55), t.nav)).toBeGreaterThanOrEqual(3)
      expect(contrast(t.focus, t.nav)).toBeGreaterThanOrEqual(3)
      expect(contrast(t.accent, t.nav)).toBeGreaterThanOrEqual(3)
    })
  }
})

describe('construction-grid', () => {
  const css = () => themeCss('construction-grid')
  /** color-mix(in srgb, a w, b) */
  const mix = (a: string, b: string, w: number) =>
    '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * w + parseInt(b.slice(i, i + 2), 16) * (1 - w)).toString(16).padStart(2, '0')).join('')
  /** rgba(r,g,b,a) composited over a hex ground */
  const over = (rgba: string, bg: string) => {
    const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number)
    return mix('#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''), bg, a)
  }

  test('visible grid, tile cards, header plane counts the group own links in cells (R1)', () => {
    renderShell('construction-grid', 'light')
    const html = document.documentElement
    expect([html.dataset.grid, html.dataset.cardStyle]).toEqual(['visible', 'tile'])
    expect(document.querySelector(`.gh-plane [role="img"][aria-label="${dev.links.filter((l) => !l.archived).length}"]`)).not.toBeNull()
  })
  test('list renders .tile elements, not .row; no inline columns (the stylesheet snaps them)', () => {
    renderShell('construction-grid', 'light')
    const list = screen.getByRole('grid')
    expect(list.tagName).toBe('DIV')
    expect(list).toHaveClass('tiles')
    expect(list.querySelectorAll(':scope > .tile[role="row"]')).toHaveLength(dev.links.filter((l) => !l.archived).length)
    expect(list.querySelector('.row')).toBeNull()
    expect(list.style.gridTemplateColumns).toBe('')
    expect(document.getElementById(`row-${rustStd.id}`)).toHaveAttribute('aria-selected', 'true')
  })
  test('subgroup labels render as .sub boxes between tile groups', () => {
    renderShell('construction-grid', 'light')
    const sub = document.querySelector('.tiles .sub')
    expect(sub).toHaveTextContent('Subgroups')
    const box = sub!.closest('.tiles')!
    expect(box.getAttribute('role')).not.toBe('listbox') // subgroups aren't options of the link listbox
    for (const name of ['Rust', 'Frontend', 'Infra']) expect(within(box as HTMLElement).getByRole('button', { name: new RegExp(`^${name}`) })).toHaveClass('tile')
  })

  test('cards snap to whole grid cells, a cell apart; the list is padded one cell', () => {
    const tiles = fs.readFileSync(`${cwd}/src/ui/theme/tiles.css`, 'utf8')
    expect(tiles).toMatch(/\[data-grid='visible'\]\) \.tiles:not\(\.tiles-icon\)\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fill, calc\(var\(--cols\) \* var\(--cell\)\)\)[^}]*grid-auto-rows:\s*minmax\(calc\(var\(--rows\) \* var\(--cell\)\), auto\)[^}]*gap:\s*var\(--cell\)/)
    expect(css()).toMatch(/\.tiles\s*\{\s*padding:\s*var\(--grid-cell/)
  })
  test('grid fades in under the header over 240px (a --bg veil, not a mask); lines softened 40% toward the ground', () => {
    expect(css()).toMatch(/\.main > \.mh::after\s*\{[^}]*top:\s*100%;[^}]*height:\s*var\(--cg-fade, 240px\);[^}]*z-index:\s*-1;[^}]*linear-gradient\(to bottom, var\(--bg\), transparent\)/)
    expect(css()).not.toMatch(/\.main[^{]*\{[^}]*background-position/)
    for (const [mode, from] of [['light', '#D6DCFF'], ['dark', '#1E2550']] as const) {
      const t = BUILTINS['construction-grid'][mode]
      expect(t.gridLine.toLowerCase()).toBe(mix(from, t.bg, 0.6))
    }
  })
  test('selected tile is --sel; active nav item is accent text with an 8px marker', () => {
    expect(css()).toMatch(/\.tile\[aria-selected='true'\]\s*\{[^}]*background:\s*var\(--sel\)/)
    expect(css()).toMatch(/\.nav-item\[aria-current='true'\][^{]*\{[^}]*color:\s*var\(--cg-active, var\(--accent-text, var\(--accent\)\)\)/)
    expect(css()).toMatch(/\[data-mode='dark'\] \.nav\s*\{\s*--cg-active:\s*var\(--accent-text, color-mix\(in srgb, var\(--accent\) 60%, var\(--fg\)\)\)/)
    expect(css()).toMatch(/::before\s*\{[^}]*width:\s*8px;[^}]*height:\s*8px;[^}]*background:\s*var\(--marker\)/)
  })
  test('buttons on the active nav row stay plain (--bg / --fg): the item has no --sel fill', () => {
    const m = css().match(/([^{}]*\.nav-move[^{}]*)\{([^}]*)\}/)!
    expect(m[1]).toMatch(/\.nav-row:has\(> \.nav-item:is\(\[aria-current='true'\], \[aria-pressed='true'\]\)\)/)
    expect(m[1]).toContain('.nav-opts .btn')
    for (const d of [/background:\s*var\(--bg\)/, /border-color:\s*var\(--line-3\)/, /--fg:\s*inherit/, /color:\s*var\(--fg\)/]) expect(m[2]).toMatch(d)
  })
  test('detail rows are 48px with hairlines', () => {
    expect(css()).toMatch(/\.detail > dl > :is\(dt, dd\)\s*\{[^}]*min-height:\s*48px[^}]*border-bottom:\s*1px solid var\(--line\)/)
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
  test('faint dot grid, monumental count, accent only on the active path, bare number in detail', () => {
    const detail = renderShell('index-grid')
    const html = document.documentElement
    expect(html.dataset.grid).toBe('faint')
    expect(html.dataset.accentRule).toBe('active-path-only')
    expect(document.querySelector('.gh-mono .gh-count')?.textContent).toMatch(/^\d+$/)
    // the nav marks the active path with aria-current (painted --sel / --on-sel), not an `on` class
    const current = [...document.querySelectorAll('.nav-item[aria-current="true"]')]
    expect(current.map((e) => e.querySelector('.name')?.textContent)).toEqual(['Dev'])
    expect(detail.querySelector('.short-detail')?.textContent).toBe('LR-RS') // the catalog number (P2-005)
  })
  test('css: cards and table rows veil the dots, 44px mono detail number', () => {
    const css = themeCss('index-grid')
    expect(css).toMatch(/--row-veil:\s*color-mix\(in srgb, var\(--bg\) 86%, transparent\)/)
    expect(css).toMatch(/\.tile\s*\{[^}]*background-color:\s*var\(--row-veil\)/)
    expect(css).toMatch(/\.dt-row\s*\{[^}]*background-color:\s*var\(--row-veil\)/)
    expect(css).toMatch(/\.short-detail\s*\{[^}]*font:\s*700 44px\/1 var\(--mono\)/)
    // orange fails 3:1 on light paper (2.9:1): the light detail number is --fg, accent stays its underline
    expect(css).toMatch(/\[data-mode='light'\]\s*\.short-detail\s*\{[^}]*color:\s*var\(--fg\)/)
  })
  test('the title banner is solid --bg over the grid: no dots behind the path, title, count or actions', () => {
    const slots = fs.readFileSync(`${cwd}/src/ui/theme/slots.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(slots).toMatch(/:is\(\[data-grid='faint'\], \[data-grid='visible'\]\) \.mh \{ background-color: var\(--bg\); \}/)
    expect(themeCss('index-grid')).not.toMatch(/\.mh\s*\{[^}]*transparent/)
  })
  for (const mode of ['light', 'dark'] as const) {
    test(`${mode}: text 4.5:1, accent number / focus / control borders 3:1`, () => {
      const t = BUILTINS['index-grid'][mode]
      expect(t.bg).toBe(mode === 'dark' ? '#0E0E0E' : '#F2F1EC')
      for (const c of [t.fg, t.fg2, t.fg3]) expect(contrast(c, t.bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.onSel, flatten(t.sel, t.bg))).toBeGreaterThanOrEqual(4.5) // the selection tint (P2-012)
      expect(contrast(t.onAccent, t.accent)).toBeGreaterThanOrEqual(4.5) // the active nav block
      expect(contrast(mode === 'dark' ? t.accent : t.fg, t.bg)).toBeGreaterThanOrEqual(3) // 44px detail number
      expect(contrast(t.focus, t.bg)).toBeGreaterThanOrEqual(4.5) // ring, and the detail URL text
      expect(contrast(t.line3, t.bg)).toBeGreaterThanOrEqual(3)
    })
  }
})
