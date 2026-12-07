import { act } from '@testing-library/react'
import { beforeEach, describe, expect, test } from 'vitest'
import { findGroup } from '../model/tree'
import type { Collection, Group } from '../model/types'
import { parseCollection, serializeCollection } from '../model/yaml'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { contrast, mixOver } from './contrast'
import { resetGroupTheme, setGroupThemeFields } from './edit'
import { groupOverride, groupVars, normalizeGroupTheme } from './groupOverride'
import { resolveTheme } from './resolve'

const DEV = 'g_00000002'
const RUST = 'g_00000003'
const GAMES = 'g_00000006'
const theme = (base: string, dark = true) => resolveTheme({ settings: { base, mode: dark ? 'dark' : 'light' }, device: null, url: null, systemDark: dark })
const lib = (patch: (c: Collection) => void = () => {}) => {
  const c = structuredClone(SAMPLE)
  patch(c)
  return c
}
const g = (c: Collection, id: string) => findGroup(c, id) as Group

describe('groupOverride', () => {
  test('nearest ancestor wins per key; unrelated groups get {}', () => {
    const c = lib((c) => (g(c, DEV).theme = { accent: '#00FF00', layout: { cardStyle: 'tile' } }))
    expect(groupOverride(c, RUST).accent).toBe('#00FF00')
    g(c, RUST).theme = { accent: '#0000FF', layout: { density: 'compact' } }
    expect(groupOverride(c, RUST)).toEqual({ accent: '#0000FF', layout: { cardStyle: 'tile', density: 'compact' } })
    expect(groupOverride(c, GAMES)).toEqual({})
    expect(groupOverride(c, null)).toEqual({})
  })
  test('validates like theme settings (imported): unsafe accent, local background, bad layout dropped', () => {
    const n = normalizeGroupTheme({
      accent: 'red;}body{x:1',
      background: { kind: 'local', value: 'bg_abcdefgh' },
      layout: { cardStyle: 'nope', columns: 3 },
      evil: 1,
    })
    expect(n.theme).toEqual({ layout: { columns: 3 } })
    expect(n.issues.length).toBeGreaterThanOrEqual(4)
    const img = (value: string) => normalizeGroupTheme({ background: { kind: 'image', value } }).theme
    expect(img('https://x.test/a.png')).toEqual({ background: { kind: 'image', value: 'https://x.test/a.png' } })
    expect(img('http://x.test/a.png')).toEqual({ background: { kind: 'image', value: 'http://x.test/a.png' } }) // intranet
    expect(img('javascript:alert(1)')).toEqual({})
    expect(img('https://x.test/a.png")')).toEqual({})
    expect(img('https://x.test/a b.png')).toEqual({})
    expect(normalizeGroupTheme({ background: { kind: 'solid', value: '#123456' } }).theme).toEqual({ background: { kind: 'solid', value: '#123456' } })
    expect(normalizeGroupTheme({ accent: 'rgba(0,0,0,.5)' }).theme).toEqual({})
    expect(normalizeGroupTheme('x').theme).toEqual({})
  })
})

describe('groupVars', () => {
  test('TY dark: sel === accent (the IG --sel is a tint since P2-012), so --sel follows the group accent', () => {
    const v = groupVars({ accent: '#00FF00' }, theme('terminal-yellow'))
    expect(v['--accent']).toBe('#00FF00')
    expect(v['--sel']).toBe('#00FF00')
  })
  test('CN dark: only --accent', () => {
    expect(groupVars({ accent: '#00FF00' }, theme('catalog-number'))).toEqual({ '--accent': '#00FF00' })
  })
  test('no accent: no vars', () => {
    expect(groupVars({}, theme('index-grid'))).toEqual({})
  })
  test('light accent under TY dark: dark on-sel/on-accent text >= 4.5', () => {
    const v = groupVars({ accent: '#FFFF00' }, theme('terminal-yellow'))
    const onSel = v['--on-sel'] ?? theme('terminal-yellow').tokens.onSel
    expect(contrast(onSel, '#FFFF00')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(onSel, '#000000')).toBeLessThan(4.5) // dark text
  })
  test('dark accent: light text replaces a failing on-sel and on-accent', () => {
    const v = groupVars({ accent: '#1A1A80' }, theme('terminal-yellow'))
    expect(v['--on-sel']).toBeDefined()
    expect(contrast(v['--on-sel'], '#1A1A80')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(v['--on-accent'], '#1A1A80')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(v['--on-sel'], '#000000')).toBeGreaterThan(4.5) // light text
  })
  test('every theme x mode: on-sel / on-accent pass for extreme accents', () => {
    for (const base of ['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow'])
      for (const dark of [true, false])
        for (const accent of ['#FFFF00', '#000080', '#00A86B', '#FFE600', '#777777']) {
          const t = theme(base, dark)
          const v = groupVars({ accent }, t)
          expect(contrast(v['--on-accent'] ?? t.tokens.onAccent, accent)).toBeGreaterThanOrEqual(4.5)
          if (v['--sel']) expect(contrast(v['--on-sel'] ?? t.tokens.onSel, accent)).toBeGreaterThanOrEqual(4.5)
        }
  })
})

describe('accent as text / ring', () => {
  const THEMES = ['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow']
  for (const base of THEMES)
    for (const dark of [true, false])
      for (const accent of ['#00A86B', '#000080', '#FFFF00'])
        test(`${base} ${dark ? 'dark' : 'light'} ${accent}: text >= 4.5, rings >= 3`, () => {
          const t = theme(base, dark)
          const v = groupVars({ accent }, t)
          const text = v['--accent-text'] ?? accent
          expect(contrast(text, t.tokens.bg)).toBeGreaterThanOrEqual(4.5) // CG nav item, IG detail number
          expect(contrast(v['--accent-ring'] ?? accent, t.tokens.bg)).toBeGreaterThanOrEqual(3) // --accent-use marks
          expect(contrast(v['--accent-nav'] ?? accent, t.tokens.nav)).toBeGreaterThanOrEqual(3) // TY nav ring
          // CG dark without --accent-text falls back to its 60% mix toward --fg
          if (base === 'construction-grid' && dark && !v['--accent-text'])
            expect(contrast(mixOver(accent, t.tokens.fg, 0.6)!, t.tokens.bg)).toBeGreaterThanOrEqual(4.5)
        })
  test('passing accents add no extra vars', () => {
    expect(groupVars({ accent: '#00FF00' }, theme('catalog-number'))).toEqual({ '--accent': '#00FF00' })
  })
  test('css: accent text and rings read the adjusted vars', async () => {
    const fsMod = 'node:fs'
    const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
    const dir = (globalThis as unknown as { process: { cwd(): string } }).process.cwd() + '/src/ui/theme/'
    const read = (f: string) => fs.readFileSync(dir + f, 'utf8')
    expect(read('themes/construction-grid.css')).toMatch(/--cg-active:\s*var\(--accent-text,/)
    expect(read('themes/construction-grid.css')).toMatch(/color:\s*var\(--cg-active, var\(--accent-text, var\(--accent\)\)\)/)
    expect(read('themes/index-grid.css')).toMatch(/\.short-detail \{[^}]*color:\s*var\(--accent-text, var\(--accent\)\)/)
    expect(read('themes/terminal-yellow.css')).toMatch(/inset 0 0 0 1\.5px var\(--accent-nav, var\(--accent\)\)/)
    expect(read('slots.css')).toMatch(/--accent-use:\s*var\(--accent-ring, var\(--accent\)\)/)
  })
})

describe('store edits', () => {
  beforeEach(() => act(() => useLibrary.getState().load(structuredClone(SAMPLE))))
  test('one group appearance edit is one undo step; reset deletes group.theme', () => {
    act(() => setGroupThemeFields(DEV, [['tokens.accent', '#00A86B'], ['light.accent', undefined], ['dark.accent', undefined]]))
    expect(g(useLibrary.getState().collection, DEV).theme).toEqual({ accent: '#00A86B' })
    act(() => setGroupThemeFields(DEV, [['layout.cardStyle', 'tile']]))
    act(() => useLibrary.getState().undo())
    expect(g(useLibrary.getState().collection, DEV).theme).toEqual({ accent: '#00A86B' })
    act(() => resetGroupTheme(DEV))
    expect('theme' in g(useLibrary.getState().collection, DEV)).toBe(false)
    act(() => useLibrary.getState().undo())
    expect(g(useLibrary.getState().collection, DEV).theme).toEqual({ accent: '#00A86B' })
  })
  test('resetting the last nested field prunes empty maps (no layout: {})', () => {
    act(() => setGroupThemeFields(DEV, [['layout.cardStyle', 'tile']]))
    act(() => setGroupThemeFields(DEV, [['layout.cardStyle', undefined]]))
    expect('theme' in g(useLibrary.getState().collection, DEV)).toBe(false)
  })
  test('unsafe paths are ignored', () => {
    const before = useLibrary.getState().collection
    act(() => setGroupThemeFields(DEV, [['__proto__.x', 1]]))
    expect(useLibrary.getState().collection).toBe(before)
  })
})

test('YAML round trip keeps theme: on the group', () => {
  const c = lib((c) => (g(c, DEV).theme = { accent: '#00FF00', background: { kind: 'solid', value: '#102030' } }))
  const text = serializeCollection(c)
  expect(text).toContain('theme:')
  const back = parseCollection(text)
  if (!back.ok) throw new Error(back.error)
  expect(g(back.collection, DEV).theme).toEqual({ accent: '#00FF00', background: { kind: 'solid', value: '#102030' } })
})
