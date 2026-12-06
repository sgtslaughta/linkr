import { beforeAll, describe, expect, it } from 'vitest'
import { icons } from 'lucide-react'
import { lucideIcon } from './LinkIcon'
import { LUCIDE, glyphSections, loadAllGlyphs, loadGlyphBrands, pendingSets, searchGlyphs } from './glyphs'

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
  it('browses every lucide glyph and brand, grouped by source', () => {
    const [l, b] = glyphSections()
    expect(l).toMatchObject({ id: 'lucide', label: 'Glyphs (Lucide)' })
    expect(l.glyphs).toHaveLength(LUCIDE.length)
    expect(LUCIDE.length).toBeGreaterThan(1500)
    expect(b).toMatchObject({ id: 'simple', label: 'Brands (Simple Icons)' })
    expect(b.glyphs.length).toBeGreaterThan(3000)
    expect(searchGlyphs('')).toHaveLength(l.glyphs.length + b.glyphs.length)
    // search is not capped: every substring match is reachable
    expect(searchGlyphs('arrow').length).toBeGreaterThan(120)
  })
  it('appends Logos and Fun sections once their chunks land; search spans every set', async () => {
    await loadAllGlyphs()
    expect(pendingSets()).toEqual([])
    expect(glyphSections().map((s) => s.label)).toEqual(['Glyphs (Lucide)', 'Brands (Simple Icons)', 'Logos (full colour)', 'Fun (Fluent Emoji)'])
    expect(searchGlyphs('fire')[0].value).toBe('fun:fire')
    expect(searchGlyphs('skull').map((g) => g.value)).toContain('fun:skull')
    expect(searchGlyphs('fun:skull')[0].value).toBe('fun:skull')
    expect(searchGlyphs('fun:skull').every((g) => g.value.startsWith('fun:'))).toBe(true)
    for (const q of ['clown', 'moai', 'rocket', 'party', 'cat']) expect(searchGlyphs(q).some((g) => g.value.startsWith('fun:')), q).toBe(true)
    expect(searchGlyphs('github').map((g) => g.value)).toEqual(expect.arrayContaining(['simple:github', 'logos:github-icon', 'logos:github']))
  })
  it('caps the result count', () => {
    expect(searchGlyphs('', 50)).toHaveLength(50)
    expect(searchGlyphs('zzzzqqq')).toEqual([])
  })
})
