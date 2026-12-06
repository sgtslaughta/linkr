import { beforeAll, describe, expect, it } from 'vitest'
import { sanitizeSvgBody } from './iconify'
import { loadSet, logoByHost, setIcon, setNames, setStatus } from './sets'

beforeAll(() => Promise.all([loadSet('logos'), loadSet('fun')]), 30_000)

describe('sanitizeSvgBody', () => {
  it('keeps svg drawing markup', () => {
    const b = sanitizeSvgBody('<defs><linearGradient id="a"><stop offset="0" stop-color="#f00"/></linearGradient></defs><path fill="url(#a)" d="M0 0h1"/>')
    expect(b).toContain('<linearGradient id="a">')
    expect(b).toContain('fill="url(#a)"')
  })
  it('drops scripts, handlers, foreign elements and outside references', () => {
    const b = sanitizeSvgBody(
      '<script>alert(1)</script><path onload="alert(1)" d="M0 0"/><foreignObject><div/></foreignObject>' +
        '<use href="https://x.test/a.svg#b"/><path fill="url(https://x.test/p)" d="M1 1"/><image href="data:x"/><mask style="mask-type:alpha"/>',
    )
    expect(b).not.toMatch(/script|onload|foreignObject|https|image|style=/)
    expect(b).toContain('mask-type="alpha"')
  })
})

describe('bundled sets', () => {
  it('load lazily with their names', () => {
    expect(setStatus('logos')).toBe('done')
    expect(setNames('logos')).toContain('github-icon')
    expect(setNames('fun')).toEqual(expect.arrayContaining(['fire', 'skull', 'clown-face', 'moai', 'rocket', 'party-popper', 'cat']))
  })
  it('draws a full-colour icon', () => {
    const g = setIcon('logos', 'google-icon', '#ffffff')!
    expect(g.viewBox).toBe('0 0 256 262')
    expect(g.colors.length).toBeGreaterThan(2)
    expect(setIcon('fun', 'nope-not-here')).toBeUndefined()
  })
  it('a black mark on a dark ground switches to currentColor; it keeps its colour on a light ground', () => {
    expect(setIcon('logos', 'github-icon', '#ffffff')!.body).toContain('fill="#161614"')
    expect(setIcon('logos', 'github-icon', '#0d0d0d')!.body).toContain('fill="currentColor"')
    // x paints the default black (no fill attribute): the whole mark takes the text colour
    expect(setIcon('logos', 'x', '#ffffff')!.fill).toBeUndefined()
    expect(setIcon('logos', 'x', '#0d0d0d')!.fill).toBe('currentColor')
  })
  it('emoji and many-colour logos keep their colours on any ground', () => {
    expect(setIcon('fun', 'fire', '#F7F7F5')!.body).not.toContain('currentColor')
    expect(setIcon('logos', 'google-icon', '#000000')!.body).not.toContain('currentColor')
  })
  it('uses the -dark variant when one exists', () => {
    expect(setIcon('logos', 'openrouter-icon', '#ffffff')!.colors).toEqual(['#7624f4'])
    expect(setIcon('logos', 'openrouter-icon', '#333333')!.colors).toEqual(['#c8ff00'])
  })
  it('finds a square logo for a host, never a wide wordmark', () => {
    expect(logoByHost('github.com')).toBe('github-icon')
    expect(logoByHost('www.youtube.com')).toBe('youtube-icon')
    expect(logoByHost('zzqq-unknown.test')).toBeUndefined()
  })
})
