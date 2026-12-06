import { beforeEach, describe, expect, it } from 'vitest'
import { applyTheme, replayTheme, themeCss } from './apply'
import { resolveTheme } from './resolve'

const resolved = resolveTheme({ settings: {}, device: null, url: null, systemDark: true })
const root = () => document.documentElement

describe('applyTheme', () => {
  beforeEach(() => {
    localStorage.clear()
    root().removeAttribute('style')
  })
  it('sets tokens via CSSOM on <html> (CSP-safe), data attrs, meta, cache', () => {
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
    expect(localStorage.getItem('linkr:theme-css')).toBe(themeCss(resolved))
    expect(JSON.parse(localStorage.getItem('linkr:theme-attrs')!).theme).toBe('catalog-number')
  })
  it('themeCss is one declaration per token', () => {
    expect(themeCss(resolved)).toMatch(/^:root\{--bg:#000000;.*\}$/)
  })
  it('replays the cache before first render; rejects tampered values', () => {
    applyTheme(resolveTheme({ settings: { base: 'index-grid', mode: 'light' }, device: null, url: null, systemDark: true }))
    root().removeAttribute('style')
    delete root().dataset.theme
    expect(replayTheme()).toBe(true)
    expect(root().style.getPropertyValue('--bg')).toBe('#F2F1EC')
    expect(root().dataset.theme).toBe('index-grid')
    localStorage.setItem('linkr:theme-css', ':root{--bg:url(x);--fg:#123456}')
    localStorage.setItem('linkr:theme-attrs', '{"theme":"a b<","onclick":"x"}')
    root().removeAttribute('style')
    replayTheme()
    expect(root().style.getPropertyValue('--bg')).toBe('')
    expect(root().style.getPropertyValue('--fg')).toBe('#123456')
    expect(root().dataset.theme).toBe('index-grid')
    expect(root().getAttribute('onclick')).toBeNull()
    expect(root().dataset.onclick).toBeUndefined()
    localStorage.clear()
    expect(replayTheme()).toBe(false)
  })
})
