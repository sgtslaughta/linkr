import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import type { ThemeSettings } from '../../theme/types'
import { Shell } from '../Shell'

// P1-127: Spacing, Row height, Icon size and Border width reach every view. jsdom resolves no var(), so the
// JS-driven parts (table rows, icon pixels, --row-d) are asserted live and the CSS wiring by its rules;
// scripts/check-tokens.mjs checks computed styles in a real browser.
const DEV = 'g_00000002'
function shell(theme: ThemeSettings, view?: 'table' | 'miller' | 'start') {
  const c = structuredClone(SAMPLE)
  c.settings.theme = theme
  if (view) c.settings.view = view
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: DEV, linkId: null })
  })
  render(<Shell />)
}
const rowD = () => document.documentElement.style.getPropertyValue('--row-d')
const borderD = () => document.documentElement.style.getPropertyValue('--border-d')
const dtH = () => screen.getByRole('grid').style.getPropertyValue('--dt-h')
const px = (el: Element) => Number(el.getAttribute('width') ?? Number.parseFloat((el as HTMLElement).style.width))

beforeEach(() => localStorage.clear())
afterEach(() => cleanup())

describe('Row height', () => {
  test('the theme default changes nothing (TY 64px, others 48px)', () => {
    shell({}, 'table')
    expect(rowD()).toBe('0px')
    expect(dtH()).toBe('32px')
    cleanup()
    shell({ base: 'terminal-yellow' }, 'table')
    expect(rowD()).toBe('0px')
    expect(dtH()).toBe('32px')
  })
  test('taller rows: the difference is added to table rows; shorter ones stop at their content (24px control + line)', () => {
    shell({ tokens: { rowH: '64px' } }, 'table')
    expect(rowD()).toBe('16px')
    expect(dtH()).toBe('48px')
    cleanup()
    shell({ tokens: { rowH: '32px' } }, 'table')
    expect(rowD()).toBe('-16px')
    expect(dtH()).toBe('25px')
  })
})

describe('table rows are never shorter than their content (review I1: windowing math == rendered rows)', () => {
  test.each([
    ['big icons', { tokens: { iconSize: '32px' } }, '37px'],
    ['TY: shortest rows, thickest lines', { base: 'terminal-yellow', tokens: { rowH: '32px', borderW: '3px' } }, '27px'],
    ['spacious: the description line too', { tokens: { iconSize: '32px' }, layout: { density: 'spacious' } }, '53px'],
  ] as [string, ThemeSettings, string][])('%s', (_, theme, h) => {
    shell(theme, 'table')
    expect(dtH()).toBe(h)
  })
})

describe('Border width', () => {
  test('--border-d is the difference from the theme default (TY 1.5px, others 1px)', () => {
    shell({ base: 'terminal-yellow' })
    expect(borderD()).toBe('0px')
    cleanup()
    shell({ base: 'terminal-yellow', tokens: { borderW: '3px' } })
    expect(borderD()).toBe('1.5px')
    cleanup()
    shell({ tokens: { borderW: '0px' } })
    expect(borderD()).toBe('-1px')
  })
})

describe('Icon size', () => {
  test('link icons scale with the token (16px is the default)', () => {
    shell({}, 'table')
    const base = px(document.querySelector('.dt-t .fav > *')!)
    cleanup()
    shell({ tokens: { iconSize: '32px' } }, 'table')
    expect(px(document.querySelector('.dt-t .fav > *')!)).toBe(base * 2)
  })
})

const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()
const css = (f: string) => fs.readFileSync(`${cwd}/src/ui/theme/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
/** The declaration block of the first rule whose selector is exactly `sel`. */
const rule = (src: string, sel: string) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = new RegExp(`(?:^|\\})\\s*${esc} \\{([^}]*)\\}`).exec(src)
  expect(m, sel).not.toBeNull()
  return m![1]
}

describe('the CSS reads the tokens in every view', () => {
  const wired: [string, string, RegExp][] = [
    // cards
    ['tiles.css', '.tiles', /--tile-gap:\s*calc\(var\(--space\)/],
    ['tiles.css', '.tiles', /--tile-pad:\s*calc\(var\(--space\)/],
    ['tiles.css', '.tile-h .fav', /var\(--icon-size\)/],
    ['tiles.css', '.tile', /var\(--border-w\)/],
    // table
    ['table.css', '.dt th,\n.dt td', /padding:\s*0 var\(--space\)/],
    ['table.css', '.dt td', /var\(--border-w\) solid/],
    ['table.css', '.dt-t .fav', /var\(--icon-size\)/],
    // start
    ['start.css', '.start', /gap:\s*calc\(var\(--space\)/],
    ['start.css', '.start-link', /min-height:\s*max\(24px, calc\(32px \+ var\(--row-d\)\)\)/],
    ['start.css', '.start-link', /gap:\s*calc\(var\(--space\)/],
    ['start.css', '.start-h', /var\(--border-w\) solid/],
    // a 2px rule in every theme at its default (TY's 1.5px border would make it 3px): it moves by the difference
    ['start.css', '.start-col', /border-top:\s*max\(0px, calc\(2px \+ var\(--border-d\) \* 2\)\) solid/],
    // columns
    ['miller.css', '.miller-item', /min-height:\s*max\(24px, calc\(32px \+ var\(--row-d\)\)\)/],
    ['miller.css', '.miller-item', /padding:\s*3px var\(--space\)/],
    ['miller.css', '.miller-col', /var\(--border-w\) solid/],
    // sidebar and detail
    ['layout.css', '.nav-item', /height:\s*max\(24px, calc\(30px \+ var\(--row-d\)\)\)/],
    ['layout.css', '.nav-item', /gap:\s*calc\(var\(--space\)/],
    ['layout.css', '.nav-item > svg', /var\(--icon-size\)/],
    ['layout.css', '.nav', /var\(--border-w\) solid/],
    ['layout.css', '.detail', /padding:\s*calc\(var\(--space\)/],
    ['layout.css', '.detail', /var\(--border-w\) solid/],
    // the sidebar on the right swaps which side the lines are on
    ['slots.css', "[data-sidebar='right'] .detail", /border-right: var\(--border-w\) solid/],
    ['slots.css', "[data-sidebar='right'] .nav", /border-left: var\(--border-w\) solid/],
    // theme overrides keep the wiring
    ['themes/terminal-yellow.css', "[data-theme='terminal-yellow'] .nav-item", /max\(24px, calc\(34px \+ var\(--row-d\)\)\)/],
    ['themes/index-grid.css', "[data-theme='index-grid'] .nav-item", /max\(24px, calc\(32px \+ var\(--row-d\)\)\)/],
    ['themes/terminal-yellow.css', "[data-theme='terminal-yellow'] .tile-h .fav.picto", /var\(--icon-size\)/],
    ['themes/construction-grid.css', "[data-theme='construction-grid'] .tile-h .fav", /var\(--icon-size\)/],
    // Index Grid draws card lines as inset shadows (border: 0)
    ['themes/index-grid.css', "[data-theme='index-grid'] .tile:not([aria-selected='true'])", /inset var\(--border-w\) 0 0/],
  ]
  test.each(wired)('%s %s', (file, sel, re) => expect(rule(css(file), sel)).toMatch(re))
})
