import { describe, expect, it } from 'vitest'
import { emptyCollection } from './types'
import type { Link } from './types'
import { addGroup, addLink } from './tree'
import { findDuplicates, mergeLinkInto, normalizeUrl } from './dedup'

describe('normalizeUrl', () => {
  it('strips www, tracking params, trailing slash; keeps hash', () => {
    expect(normalizeUrl('https://WWW.Example.com/a/?utm_source=x&b=1&fbclid=y#h')).toBe(
      'https://example.com/a?b=1#h',
    )
  })
  it('drops root slash and tracking-only query', () => {
    expect(normalizeUrl('https://example.com/')).toBe('https://example.com')
    expect(normalizeUrl('https://example.com/?gclid=1&UTM_Medium=2')).toBe('https://example.com')
  })
  it('keeps path case and scheme difference', () => {
    expect(normalizeUrl('https://example.com/A/b')).toBe('https://example.com/A/b')
    expect(normalizeUrl('http://a.com')).not.toBe(normalizeUrl('https://a.com'))
  })
  it('trims non-http and unparsable', () => {
    expect(normalizeUrl('mailto:X@y.z ')).toBe('mailto:X@y.z')
    expect(normalizeUrl(' not a url ')).toBe('not a url')
  })
})

describe('findDuplicates', () => {
  it('clusters live links, ignores trash', () => {
    const c = emptyCollection()
    const g1 = addGroup(c, null, 'G1')
    const g2 = addGroup(c, null, 'G2')
    addLink(c, g1, { url: 'https://www.a.com/', title: '1' })
    addLink(c, g2, { url: 'https://a.com?utm_campaign=z', title: '2' })
    addLink(c, g2, { url: 'https://b.com', title: '3' })
    c.trash.push({
      item: { id: 't', url: 'https://b.com', title: 't', added: '', updated: '' },
      from: g2,
      deleted: '',
    })
    const out = findDuplicates(c)
    expect(out).toHaveLength(1)
    expect(out[0].key).toBe('https://a.com')
    expect(out[0].items.map((i) => i.groupId)).toEqual([g1, g2])
  })
})

describe('mergeLinkInto', () => {
  it('unions tags and fills empty fields', () => {
    const t = { tags: ['a'], desc: '' } as unknown as Link
    mergeLinkInto(t, { tags: ['b', 'a'], desc: 'd', short: 'rs' }, () => false)
    expect(t.tags).toEqual(['a', 'b'])
    expect(t.desc).toBe('d')
    expect(t.short).toBeUndefined()
  })
  it('short, pinned, added', () => {
    const t = { added: '2024-02-01', title: 'T' } as unknown as Link
    mergeLinkInto(t, { short: 'rs', pinned: true, added: '2024-01-01', title: 'X' }, () => true)
    expect(t.short).toBe('rs')
    expect(t.pinned).toBe(true)
    expect(t.added).toBe('2024-01-01')
    expect(t.title).toBe('T')
  })
})
