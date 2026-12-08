import { describe, expect, it } from 'vitest'
import { BUILTINS } from './builtins'
import { resolveTheme } from './resolve'
import type { ThemeId } from './types'

const r = (settings: unknown, o: { device?: object | null; url?: object | null; systemDark?: boolean } = {}) =>
  resolveTheme({ settings, device: o.device ?? null, url: o.url ?? null, systemDark: o.systemDark ?? true })

describe('resolveTheme', () => {
  it('defaults to Catalog Number following the system', () => {
    const d = r({})
    expect([d.id, d.mode]).toEqual(['catalog-number', 'dark'])
    expect([d.tokens.bg, d.tokens.surface]).toEqual(['#000000', '#000000']) // CN dark is pure black (user decision)
    expect(r({}, { systemDark: false }).tokens.bg).toBe('#F7F7F5')
  })
  it('base + explicit mode', () => {
    const t = r({ base: 'index-grid', mode: 'light' })
    expect(t.tokens.bg).toBe('#F2F1EC')
    expect(t.slots.header).toBe('monumental-count')
  })
  it('token overrides: shared, then per mode', () => {
    expect(r({ tokens: { accent: '#00FF00' } }).tokens.accent).toBe('#00FF00')
    expect(r({ dark: { bg: '#000000' } }).tokens.bg).toBe('#000000')
    expect(r({ dark: { bg: '#000000' } }, { systemDark: false }).tokens.bg).toBe('#F7F7F5')
    expect(r({ base: 'index-grid' }).tokens.bg).toBe('#0E0E0E')
    expect(r({ base: 'index-grid', dark: { bg: '#000000' } }).tokens.bg).toBe('#000000')
  })
  it('precedence: settings < device < url', () => {
    expect(r({ base: 'index-grid' }, { device: { base: 'terminal-yellow' } }).id).toBe('terminal-yellow')
    const u = r({ base: 'index-grid' }, { device: { base: 'terminal-yellow' }, url: { base: 'construction-grid', mode: 'dark' } })
    expect([u.id, u.mode]).toEqual(['construction-grid', 'dark'])
  })
  it('drops invalid entries with issues, never throws', () => {
    const n = r({ base: 'nope' })
    expect(n.id).toBe('catalog-number')
    expect(n.issues.join('\n')).toContain('Unknown theme "nope"')
    const u = r({ tokens: { accent: 'red;}body{display:none' } })
    expect(u.tokens.accent).toBe(BUILTINS['catalog-number'].dark.accent)
    expect(u.issues).toContain('Unsafe value for accent')
    const s = r({ slots: { header: 'x' } })
    expect(s.slots.header).toBe('plain')
    expect(s.issues).toContain('Unknown value "x" for slots.header')
    expect(() => r('garbage')).not.toThrow()
    expect(r('garbage').id).toBe('catalog-number')
    expect(() => r({ base: '__proto__', slots: null, presets: 'x' }, { device: 5 as unknown as object })).not.toThrow()
  })
  it('caps background data URIs at 2 MB', () => {
    const ok = 'data:image/png;base64,' + 'A'.repeat(1000)
    expect(r({ background: { kind: 'image', value: ok } }).background.value).toBe(ok)
    const big = r({ background: { kind: 'image', value: 'data:image/png;base64,' + 'A'.repeat(2 * 1024 * 1024) } })
    expect(big.background).toEqual({ kind: 'none' })
    expect(big.issues.join()).toContain('over 2 MB')
  })
  it('a user preset as base', () => {
    const t = r({ base: 'p_x', presets: [{ id: 'p_x', name: 'Mine', theme: { base: 'index-grid', tokens: { fg: '#EEEEEE' } } }] })
    expect(t.id).toBe('index-grid')
    expect(t.tokens.fg).toBe('#EEEEEE')
  })
  it('every built-in x mode resolves to its AA-checked table', () => {
    for (const id of Object.keys(BUILTINS) as ThemeId[])
      for (const mode of ['light', 'dark'] as const) expect(r({ base: id, mode }).tokens).toEqual(BUILTINS[id][mode])
  })
})
