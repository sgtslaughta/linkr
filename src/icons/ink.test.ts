import { describe, expect, it } from 'vitest'
import { contrast } from '../theme/contrast'
import { brandInk, letterInk } from './ink'

const GROUNDS = ['#000000', '#0E0E0E', '#141414', '#0A0C1A', '#F7F7F5', '#F2F1EC', '#F5F5F2', '#FFFFFF']
const HUES = ['#E4002B', '#00A3E0', '#FFC72C', '#00B140']

describe('ink', () => {
  it('brand hex unless it vanishes on the ground', () => {
    expect(brandInk('181717', '#ffffff')).toBe('#181717')
    expect(brandInk('181717', '#000000')).toBe('currentColor')
    expect(brandInk('FFFFFF', '#F7F7F5')).toBe('currentColor')
    expect(brandInk('181717', 'oklch(0.2 0 0)')).toBe('#181717')
  })
  it('letter avatars keep their hue and pass 3:1 in every theme ground', () => {
    for (const g of GROUNDS)
      for (const h of HUES) {
        const { bg, fg } = letterInk(h, g)
        expect(contrast(bg, g), `${h} on ${g}`).toBeGreaterThanOrEqual(3)
        expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(3)
      }
  })
})
