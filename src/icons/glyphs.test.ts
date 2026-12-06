import { beforeAll, describe, expect, it } from 'vitest'
import { icons } from 'lucide-react'
import { lucideIcon } from './LinkIcon'
import { LUCIDE, loadGlyphBrands, searchGlyphs } from './glyphs'

beforeAll(loadGlyphBrands)

describe('glyph index', () => {
  it('every lucide name round-trips through lucideIcon', () => {
    expect(LUCIDE.length).toBe(Object.keys(icons).length)
    for (const n of LUCIDE) expect(lucideIcon(n), n).toBeDefined()
  })
  it('finds lucide and brand glyphs, best match first', () => {
    const r = searchGlyphs('github')
    expect(r[0]).toMatchObject({ value: 'simple:github', label: 'GitHub' })
    expect(searchGlyphs('git').map((g) => g.value)).toContain('lucide:git-branch')
    expect(searchGlyphs('book-open')[0].value).toBe('lucide:book-open')
  })
  it('matches brand titles and ignores case and punctuation', () => {
    expect(searchGlyphs('Stack Overflow').map((g) => g.value)).toContain('simple:stackoverflow')
  })
  it('caps the result count', () => {
    expect(searchGlyphs('', 50)).toHaveLength(50)
    expect(searchGlyphs('zzzzqqq')).toEqual([])
  })
})
