import { describe, expect, it } from 'vitest'
import { addToken, parseQuery, removeToken } from './query'

const now = new Date('2026-12-05T00:00:00Z')
const d = (s: string) => new Date(s)

describe('parseQuery', () => {
  it('parses tag/type with text and chips', () => {
    const q = parseQuery('rust tag:dev type:docs', now)
    expect(q.text).toBe('rust')
    expect(q.tags).toEqual(['dev'])
    expect(q.types).toEqual(['docs'])
    expect(q.chips.map((c) => c.raw)).toEqual(['tag:dev', 'type:docs'])
  })
  it('parses quoted in: and is:', () => {
    const q = parseQuery('in:"Dev Tools" is:pinned', now)
    expect(q.inGroups).toEqual(['Dev Tools'])
    expect(q.is).toEqual(['pinned'])
  })
  it('parses relative dates', () => {
    expect(parseQuery('added:>30d', now).dates).toEqual([
      { field: 'added', cmp: '>', date: d('2026-11-05T00:00:00Z') },
    ])
    expect(parseQuery('added:7d', now).dates[0].cmp).toBe('>')
    expect(parseQuery('added:2w', now).dates[0].date).toEqual(d('2026-11-21T00:00:00Z'))
    expect(parseQuery('added:1y', now).dates[0].date).toEqual(d('2025-12-05T00:00:00Z'))
    expect(parseQuery('added:1m', now).dates[0].date).toEqual(d('2026-11-05T00:00:00Z'))
  })
  it('parses absolute dates', () => {
    expect(parseQuery('updated:<2026-01-01', now).dates).toEqual([
      { field: 'updated', cmp: '<', date: d('2026-01-01T00:00:00Z') },
    ])
    expect(parseQuery('added:2026-03-02', now).dates[0].cmp).toBe('=')
  })
  it('reports bad dates and is values', () => {
    const q = parseQuery('added:soon', now)
    expect(q.errors).toEqual(['Unrecognized date “soon” in added:soon'])
    expect(q.dates).toEqual([])
    expect(q.chips).toHaveLength(1)
    const b = parseQuery('is:broken', now)
    expect(b.errors).toEqual(['Unknown filter “is:broken”. Use is:pinned or is:archived.'])
    expect(b.is).toEqual([])
  })
  it('treats non-operators as text', () => {
    const q = parseQuery('https://x.com foo:bar', now)
    expect(q.text).toBe('https://x.com foo:bar')
    expect(q.chips).toEqual([])
    expect(q.tags).toEqual([])
  })
  it('handles unclosed quotes and domain normalisation', () => {
    expect(parseQuery('in:"Dev', now).inGroups).toEqual(['Dev'])
    expect(parseQuery('DOMAIN:WWW.GitHub.com', now).domains).toEqual(['github.com'])
  })
  it('never throws on odd input', () => {
    const odd = ['', '-', '"', 'tag:', 'tag:"', 'tag:""', ':', 'added:>', 'added:<<1d', '"""', 'a "b', '  ', 'is:', 'added:99999999999999y', 'added:2026-13-45']
    for (const s of odd) expect(() => parseQuery(s, now)).not.toThrow()
  })
})

describe('edge cases', () => {
  it('rejects impossible calendar dates', () => {
    const q = parseQuery('added:2026-13-45', now)
    expect(q.errors).toHaveLength(1)
    expect(q.dates).toEqual([])
  })
  it('treats empty-valued operators as text', () => {
    const q = parseQuery('tag:""', now)
    expect(q.text).toBe('tag:""')
    expect(q.chips).toEqual([])
  })
  it('addToken ignores empty values and duplicates', () => {
    expect(addToken('a', 'tag', '')).toBe('a')
    expect(addToken('a', 'tag', '""')).toBe('a')
    expect(addToken('a tag:x', 'tag', 'x')).toBe('a tag:x')
    expect(addToken('in:"Dev Tools"', 'in', 'Dev Tools')).toBe('in:"Dev Tools"')
  })
})

describe('addToken/removeToken', () => {
  it('adds and quotes', () => {
    expect(addToken('a', 'in', 'Dev Tools')).toBe('a in:"Dev Tools"')
    expect(addToken('', 'tag', 'x')).toBe('tag:x')
  })
  it('removes and collapses', () => {
    expect(removeToken('a tag:x  b', 'tag:x')).toBe('a b')
    expect(removeToken('a in:"Dev Tools" b', 'in:"Dev Tools"')).toBe('a b')
  })
})
