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
})
