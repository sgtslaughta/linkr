import { beforeEach, describe, expect, it } from 'vitest'
import { applyTheme, themeCss } from './apply'
import { readThemeCache, replayTheme, writeThemeCache } from './cache'
import { resolveTheme } from './resolve'

const resolved = resolveTheme({ settings: {}, device: null, url: null, systemDark: true })
const root = () => document.documentElement

beforeEach(() => {
  localStorage.clear()
  root().removeAttribute('style')
})

describe('applyTheme', () => {
  it('sets tokens via CSSOM on <html> (CSP-safe), data attrs, meta', () => {
    applyTheme(resolved)
    applyTheme(resolved)
    expect(document.querySelectorAll('style')).toHaveLength(0)
    expect(themeCss(resolved)).toContain('--on-accent:')
    expect(root().style.getPropertyValue('--on-accent')).toBe(resolved.tokens.onAccent)
    expect(root().dataset.header).toBe('plain')
    expect(root().dataset.theme).toBe('catalog-number')
    expect(root().dataset.accentRule).toBe('everywhere')
    expect(root().dataset.texture).toBe('none')
    expect(root().style.colorScheme).toBe('dark')
    expect(document.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1)
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#000000')
  })
  it('--mono-code carries a mono font you picked to code; the theme default leaves it unset (review B)', () => {
    const ty = resolveTheme({ settings: { base: 'terminal-yellow' }, device: null, url: null, systemDark: true })
    applyTheme(ty)
    expect(root().style.getPropertyValue('--mono-code')).toBe('')
    applyTheme({ ...ty, tokens: { ...ty.tokens, mono: "'Fira Code', monospace" } })
    expect(root().style.getPropertyValue('--mono-code')).toBe("'Fira Code', monospace")
    applyTheme(ty)
    expect(root().style.getPropertyValue('--mono-code')).toBe('')
  })
  it('themeCss is one declaration per token', () => {
    expect(themeCss(resolved)).toMatch(/^:root\{--bg:#000000;.*\}$/)
  })
  it('removes inline custom properties that are not tokens', () => {
    root().style.setProperty('--evil', 'red')
    applyTheme(resolved)
    expect(root().style.getPropertyValue('--evil')).toBe('')
  })
})

describe('theme cache', () => {
  it('replays cached inputs against the current system mode; defaults when empty', () => {
    expect(replayTheme().id).toBe('catalog-number')
    writeThemeCache({ settings: { base: 'index-grid' }, device: null })
    // jsdom has no matchMedia: system = dark
    expect(replayTheme().tokens.bg).toBe('#0E0E0E')
    expect(root().dataset.theme).toBe('index-grid')
    expect(root().style.getPropertyValue('--bg')).toBe('#0E0E0E')
  })
  it('stores the normalized layer only, without image data', () => {
    writeThemeCache({ settings: { base: 'nope', tokens: { accent: 'url(x)' }, background: { kind: 'image', value: 'data:image/png;base64,AAAA' } }, device: null })
    expect(readThemeCache()?.settings).toEqual({ tokens: {} })
  })
  const img = { kind: 'image', value: 'data:image/png;base64,AAAA' }
  const mine = { id: 'p_a', name: 'A', theme: { base: 'index-grid', light: { bg: '#FAFAFA' }, tokens: { fg: '#EEEEEE' }, customCss: 'a{}', background: img } }
  const dev = { id: 'p_d', name: 'D', theme: { base: 'construction-grid', mode: 'light', background: { kind: 'solid', value: '#123456' } } }
  const other = { id: 'p_b', name: 'B', theme: { base: 'terminal-yellow', customCss: 'b{}' } }
  const presets = [mine, dev, other]
  it('never holds custom CSS, unused presets or data: images', () => {
    writeThemeCache({
      settings: { base: 'p_a', tokens: { accent: '#00FF00' }, customCss: 'x{}', background: img, presets },
      device: { base: 'p_d', customCss: 'y{}', background: img } as never,
    })
    const raw = localStorage.getItem('linkr:theme')!
    expect(raw).not.toMatch(/customCss|data:|p_b/)
    expect(raw).toMatch(/p_a.*p_d/)
  })
  it.each([
    ['preset base, settings tokens beat preset light', { base: 'p_a', mode: 'light', tokens: { bg: '#EFEFEF' }, presets }, null],
    ['device picks a built-in over a settings preset', { base: 'p_a', tokens: { accent: '#00FF00' }, presets }, { base: 'terminal-yellow' }],
    ['device picks a preset', { base: 'index-grid', presets }, { base: 'p_d' }],
    ['device tokens over settings preset', { base: 'p_a', presets, slots: { grid: 'faint' } }, { dark: { fg: '#DDDDDD' } }],
  ])('cache resolves like the live inputs: %s', (_n, settings, device) => {
    // Tokens and attributes match; image backgrounds and custom CSS are deliberately not cached.
    const pick = ({ id, mode, tokens, slots, layout }: ReturnType<typeof resolveTheme>) => ({ id, mode, tokens, slots, layout })
    const live = resolveTheme({ settings, device: device as never, url: null, systemDark: true })
    writeThemeCache({ settings, device: device as never })
    const c = readThemeCache()!
    const cached = resolveTheme({ ...c, url: null, systemDark: true })
    expect(pick(cached)).toEqual(pick(live))
  })
  it('boot never resolves custom CSS; drops legacy keys', () => {
    localStorage.setItem('linkr:theme', JSON.stringify({ settings: { customCss: 'body{display:none}' }, device: null }))
    localStorage.setItem('linkr:theme-css', ':root{}')
    localStorage.setItem('linkr:theme-attrs', '{}')
    expect(replayTheme().customCss).toBe('')
    expect(localStorage.getItem('linkr:theme-css')).toBeNull()
    expect(localStorage.getItem('linkr:theme-attrs')).toBeNull()
  })
  it('tampered cache is still sanitized', () => {
    localStorage.setItem('linkr:theme', '{"settings":{"tokens":{"bg":"red;}body{x"}},"device":{"base":"terminal-yellow"}}')
    const t = replayTheme()
    expect(t.id).toBe('terminal-yellow')
    expect(root().style.getPropertyValue('--bg')).not.toContain(';')
    localStorage.setItem('linkr:theme', 'not json')
    expect(replayTheme().id).toBe('catalog-number')
  })
})
