import { describe, expect, it } from 'vitest'
import { contrast } from './contrast'
import { isSafeTokenValue, tokenVar } from './tokens'

describe('contrast', () => {
  it('black on white is 21', () => expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 1))
  it('#777 on white', () => expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2))
  it('rgba composites over bg', () => {
    expect(Math.abs(contrast('rgba(0,0,0,0.5)', '#FFFFFF') - contrast('#808080', '#FFFFFF'))).toBeLessThan(0.05)
  })
  it('accepts #rgb', () => expect(contrast('#000', '#fff')).toBeCloseTo(21, 1))
  it('returns 0 (never throws) for hsl, named, var()', () => {
    expect(contrast('hsl(0,0%,0%)', '#fff')).toBe(0)
    expect(contrast('red', '#fff')).toBe(0)
    expect(contrast('var(--x)', '#fff')).toBe(0)
    expect(contrast('#000', 'red')).toBe(0)
  })
})

describe('tokens', () => {
  it('tokenVar', () => {
    expect(tokenVar('fg2')).toBe('--fg-2')
    expect(tokenVar('onAccent')).toBe('--on-accent')
    expect(tokenVar('tag1')).toBe('--tag-1')
    expect(tokenVar('bg')).toBe('--bg')
  })
  it('isSafeTokenValue', () => {
    expect(isSafeTokenValue('#fff')).toBe(true)
    expect(isSafeTokenValue('red;}body{x')).toBe(false)
    expect(isSafeTokenValue('url(x)')).toBe(false)
    expect(isSafeTokenValue('expression(1)')).toBe(false)
    expect(isSafeTokenValue('a'.repeat(201))).toBe(false)
  })
  it.each([
    '\\75rl(https://evil/x)', 'red /* x', '@import "x"', 'image-set(a 1x)',
    '-webkit-image-set(a 1x)', 'src(x)', 'javascript:alert(1)', 'a<b', 'a>b',
  ])('rejects %s', (v) => expect(isSafeTokenValue(v)).toBe(false))
  it.each([
    'rgba(0,0,0,.5)', 'hsl(120 50% 40%)', 'var(--x)', 'red', '"Inter", sans-serif', '14px', '1.5px',
  ])('accepts %s', (v) => expect(isSafeTokenValue(v)).toBe(true))
})
