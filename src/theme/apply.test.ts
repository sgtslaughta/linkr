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
    expect(root().style.colorScheme).toBe('dark')
    expect(document.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1)
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#000000')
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
  it('never holds custom CSS, other presets or data: images; flattens the active preset', () => {
    const img = { kind: 'image', value: 'data:image/png;base64,AAAA' }
    const mine = { id: 'p_a', name: 'A', theme: { base: 'index-grid', tokens: { fg: '#EEEEEE' }, customCss: 'a{}', background: img } }
    const other = { id: 'p_b', name: 'B', theme: { base: 'terminal-yellow', customCss: 'b{}' } }
    writeThemeCache({
      settings: { base: 'p_a', tokens: { accent: '#00FF00' }, customCss: 'x{}', presets: [mine, other] },
      device: { customCss: 'y{}', background: img, presets: [other] } as never,
    })
    const raw = localStorage.getItem('linkr:theme')!
    expect(raw).not.toMatch(/customCss|data:|presets|p_b/)
    expect(readThemeCache()).toEqual({ settings: { base: 'index-grid', tokens: { fg: '#EEEEEE', accent: '#00FF00' } }, device: {} })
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
