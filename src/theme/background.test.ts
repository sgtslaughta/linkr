import { afterEach, describe, expect, it, vi } from 'vitest'
import { backgroundVars, checkBackground, clampSurfaceAlpha, isSafeImageUrl, loadLocalBackground, saveLocalBackground } from './background'
import { normalizeThemeSettings, resolveTheme } from './resolve'

describe('normalize: image backgrounds', () => {
  const bg = (value: string, imported: boolean) => normalizeThemeSettings({ background: { kind: 'image', value } }, { imported })
  it('keeps an own-settings https image, rendered as one url', () => {
    const n = bg('https://x.test/a.jpg', false)
    expect(n.theme.background).toEqual({ kind: 'image', value: 'https://x.test/a.jpg' })
    expect(backgroundVars(n.theme.background!)['--bg-layer']).toBe('url("https://x.test/a.jpg")')
  })
  it('drops https from imported presets', () => {
    const n = bg('https://x.test/a.jpg', true)
    expect(n.theme.background).toBeUndefined()
    expect(n.issues.join()).toContain('Remote background images are not imported')
  })
  it('drops http:, javascript: and quote breakouts either way', () => {
    for (const imported of [false, true])
      for (const v of ['http://x.test/a.jpg', 'javascript:x', 'https://x.test/a.jpg"), url(http://evil.test/p'])
        expect(bg(v, imported).theme.background, `${v} ${imported}`).toBeUndefined()
  })
})

describe('isSafeImageUrl', () => {
  it('allows https and inline raster data only', () => {
    expect(isSafeImageUrl('https://x.test/a.jpg')).toBe(true)
    expect(isSafeImageUrl('http://x.test/a.jpg')).toBe(false)
    expect(isSafeImageUrl('data:image/png;base64,AAAA')).toBe(true)
    expect(isSafeImageUrl('data:image/svg+xml,<svg/>')).toBe(false)
    expect(isSafeImageUrl('javascript:x')).toBe(false)
    expect(isSafeImageUrl('blob:https://x.test/1')).toBe(false) // not minted here
  })
  it('rejects anything that could close url("…")', () => {
    for (const c of ['"', "'", '\\', '\n', '\r', '\f', '(', ')', ' ', '\t']) expect(isSafeImageUrl(`https://x.test/a${c}b.jpg`), JSON.stringify(c)).toBe(false)
  })
})

describe('backgroundVars', () => {
  it('passes a plain gradient through', () => {
    expect(backgroundVars({ kind: 'gradient', value: 'linear-gradient(red, blue)' })['--bg-layer']).toBe('linear-gradient(red, blue)')
  })
  it('drops gradients carrying urls, escapes, comments or image functions', () => {
    for (const value of [
      'linear-gradient(red, url(x))',
      'linear-gradient(red, URL(x))',
      'linear-gradient(red, u\\72l(x))',
      'linear-gradient(red /*x*/, blue)',
      'linear-gradient(red, blue), image-set("x.png" 1x)',
      'linear-gradient(red, blue), src(x)',
      'linear-gradient(red, blue); color: red',
      'url(x), linear-gradient(red, blue)',
    ])
      expect(backgroundVars({ kind: 'gradient', value })['--bg-layer'], value).toBe('none')
  })
  it('clamps blur and dim; wraps images in one quoted url', () => {
    const v = backgroundVars({ kind: 'image', value: 'https://x.test/a.jpg', blur: 99, dim: 2 })
    expect(v['--bg-blur']).toBe('40px')
    expect(v['--bg-dim']).toBe('0.9')
    expect(v['--bg-layer']).toBe('url("https://x.test/a.jpg")')
    expect(v['--bg-tint']).toBe('transparent')
  })
  it('cannot add a second layer through the url', () => {
    const v = backgroundVars({ kind: 'image', value: 'https://x.test/a.jpg"), url(http://evil.test/p' })['--bg-layer']
    expect(v).toBe('none')
  })
  it('solid must be a safe token; tint too', () => {
    expect(backgroundVars({ kind: 'solid', value: '#123456', tint: 'rgba(0,0,0,0.2)' })).toMatchObject({ '--bg-layer': '#123456', '--bg-tint': 'rgba(0,0,0,0.2)' })
    expect(backgroundVars({ kind: 'solid', value: 'red; x: url(y)', tint: 'url(x)' })).toMatchObject({ '--bg-layer': 'none', '--bg-tint': 'transparent' })
  })
  it('local shows only with a loaded object url', () => {
    expect(backgroundVars({ kind: 'local', value: 'bg_abcdefgh' })['--bg-layer']).toBe('none')
  })
})

describe('checkBackground', () => {
  it('turns invalid backgrounds into none with an issue', () => {
    expect(checkBackground({ kind: 'gradient', value: 'linear-gradient(red, url(x))' })).toEqual({ bg: { kind: 'none' }, issue: expect.stringMatching(/^Background ignored: /) })
    expect(checkBackground({ kind: 'local', value: '../x' }).bg).toEqual({ kind: 'none' })
    expect(checkBackground({ kind: 'gradient', value: 'radial-gradient(red, blue)' }).issue).toBeUndefined()
  })
  it('is applied by resolveTheme', () => {
    const t = resolveTheme({ settings: { background: { kind: 'gradient', value: 'linear-gradient(red, url(x))' } }, device: null, url: null, systemDark: true })
    expect(t.background).toEqual({ kind: 'none' })
    expect(t.issues.some((i) => i.startsWith('Background ignored: '))).toBe(true)
  })
})

describe('surface alpha floor', () => {
  it('clamps below 0.6 with an issue, leaves 1 alone', () => {
    const issues: string[] = []
    expect(clampSurfaceAlpha('0.2', issues)).toBe('0.6')
    expect(issues).toHaveLength(1)
    expect(clampSurfaceAlpha('1', issues)).toBe('1')
    expect(clampSurfaceAlpha('0.8', issues)).toBe('0.8')
    expect(issues).toHaveLength(1)
  })
  it('resolveTheme enforces it; defaults stay 1 / 0px', () => {
    const r = (tokens: object) => resolveTheme({ settings: { tokens }, device: null, url: null, systemDark: true })
    expect([r({}).tokens.surfaceAlpha, r({}).tokens.surfaceBlur]).toEqual(['1', '0px'])
    expect(r({ surfaceAlpha: '0.1' }).tokens.surfaceAlpha).toBe('0.6')
  })
})

describe('local backgrounds', () => {
  afterEach(() => vi.restoreAllMocks())
  it('rejects files over 8 MB', async () => {
    const big = new File([new Uint8Array(9 * 1024 * 1024)], 'a.png', { type: 'image/png' })
    await expect(saveLocalBackground(big)).rejects.toThrow('Image is larger than 8 MB')
  })
  it('save then load gives a blob url that the guard accepts', async () => {
    let n = 0
    URL.createObjectURL = vi.fn(() => `blob:http://localhost/${++n}`)
    URL.revokeObjectURL = vi.fn()
    const id = await saveLocalBackground(new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' }))
    expect(id).toMatch(/^bg_[a-z0-9]{8}$/)
    const url = await loadLocalBackground(id)
    expect(url).toMatch(/^blob:/)
    expect(isSafeImageUrl(url!)).toBe(true)
    expect(backgroundVars({ kind: 'local', value: id }, url!)['--bg-layer']).toBe(`url("${url}")`)
  })
  it('missing ids load as null', async () => {
    expect(await loadLocalBackground('bg_zzzzzzzz')).toBeNull()
    expect(await loadLocalBackground('nope')).toBeNull()
  })
})
