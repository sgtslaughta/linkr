import { describe, expect, it } from 'vitest'
import { sortLinks, sortedDeep, SORT_KEYS } from './sort'
import type { Group, Link } from './types'

const l = (id: string, title: string, url: string, added = '2026-01-01', updated = '2026-01-01'): Link => ({ id, title, url, added, updated })
const A = [l('a', 'item 10', 'https://b.com/x', '2026-01-02', '2026-03-01'), l('b', 'Item 2', 'https://a.com/z', '2026-01-03', '2026-01-01'), l('c', 'apple', 'https://a.com/y', '2026-01-01', '2026-02-01')]
const ids = (x: Link[]) => x.map((i) => i.id).join('')

describe('sortLinks', () => {
  it('lists the five keys', () => expect(SORT_KEYS).toEqual(['manual', 'title', 'added', 'updated', 'domain']))
  it('manual and unset keep file order (same array)', () => {
    expect(sortLinks(A, 'manual')).toBe(A)
    expect(sortLinks(A, undefined)).toBe(A)
  })
  it('title: locale, numeric, case-insensitive', () => expect(ids(sortLinks(A, 'title'))).toBe('cba'))
  it('added and updated: newest first', () => {
    expect(ids(sortLinks(A, 'added'))).toBe('bac')
    expect(ids(sortLinks(A, 'updated'))).toBe('acb')
  })
  it('domain: host then title', () => expect(ids(sortLinks(A, 'domain'))).toBe('cba'))
  it('does not mutate and is stable on ties', () => {
    const same = [l('x', 't', 'https://a.com'), l('y', 't', 'https://a.com')]
    expect(ids(sortLinks(same, 'title'))).toBe('xy')
    sortLinks(A, 'title')
    expect(ids(A)).toBe('abc')
  })
})

describe('sortedDeep and dates', () => {
  const g = (id: string, sort: Group['sort'], links: Link[], groups: Group[] = []): Group => ({ id, name: id, sort, added: '', updated: '', links, groups })
  it('walks each group in its own sort, own links first then subgroups', () => {
    const top = g('t', 'title', [l('z', 'Z', 'https://a.com'), l('a', 'A', 'https://a.com')], [g('s', undefined, [l('y', 'Y', 'https://a.com'), l('x', 'X', 'https://a.com')])])
    expect(ids(sortedDeep(top))).toBe('azyx')
  })
  it('compares mixed date formats as times', () => {
    // 23:00 at -05:00 is 04:00Z the next day: later than 01:00Z, though it sorts earlier as text
    const m = [l('a', 'a', 'https://a.com', '2026-03-03T01:00:00Z'), l('b', 'b', 'https://a.com', '2026-03-02T23:00:00-05:00')]
    expect(ids(sortLinks(m, 'added'))).toBe('ba')
  })
})
