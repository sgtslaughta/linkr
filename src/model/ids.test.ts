import { describe, expect, it } from 'vitest'
import { newId } from './ids'

describe('newId', () => {
  it('prefixes link ids with l_ and 8 base36 chars', () => {
    expect(newId('link')).toMatch(/^l_[0-9a-z]{8}$/)
  })

  it('prefixes group ids with g_ and 8 base36 chars', () => {
    expect(newId('group')).toMatch(/^g_[0-9a-z]{8}$/)
  })

  it('prefixes preset ids with p_ and 8 base36 chars', () => {
    expect(newId('preset')).toMatch(/^p_[0-9a-z]{8}$/)
  })

  it('prefixes smart collection ids with s_ and 8 base36 chars', () => {
    expect(newId('smart')).toMatch(/^s_[0-9a-z]{8}$/)
  })

  it('produces 1000 unique values', () => {
    const ids = new Set<string>()
    for (let i = 0; i < 1000; i++) ids.add(newId('link'))
    expect(ids.size).toBe(1000)
  })
})
