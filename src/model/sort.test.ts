import { describe, expect, it } from 'vitest'
import { sortLinks, SORT_KEYS } from './sort'
import type { Link } from './types'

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
