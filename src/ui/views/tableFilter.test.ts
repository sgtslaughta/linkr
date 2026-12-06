import { expect, test } from 'vitest'
import { DEFAULT_SETTINGS, type Link } from '../../model/types'
import { activeFilters, filterRows, tagOptions, typeOptions } from './tableFilter'

const s = DEFAULT_SETTINGS
const NOW = Date.parse('2026-12-06T00:00:00Z')
const L = (id: string, extra: Partial<Link>): Link => ({ id, url: `https://${id}.example/`, title: id, added: '2026-01-01T00:00:00Z', updated: '2026-01-01T00:00:00Z', ...extra })
const links = [
  L('a', { title: 'Rust Book', tags: ['dev/rust'], short: 'rb', added: '2026-12-01T00:00:00Z' }),
  L('b', { title: 'Go tour', desc: 'learn RUST later', tags: ['dev'], url: 'https://go.dev/tour' }),
  L('c', { title: 'Cats', tags: ['fun', 'devops'], type: 'video' }),
]
const ids = (f: Record<string, string>) => filterRows(links, f, s, NOW).map((l) => l.id)

test('text filters: case-insensitive contains; title also searches the description; domain the url', () => {
  expect(ids({ title: 'rust' })).toEqual(['a', 'b'])
  expect(ids({ domain: 'GO.DEV' })).toEqual(['b'])
  expect(ids({ short: 'R' })).toEqual(['a'])
})

test('tags match hierarchically, not by prefix text', () => {
  expect(ids({ tags: 'dev' })).toEqual(['a', 'b'])
  expect(ids({ tags: 'dev/rust' })).toEqual(['a'])
})

test('type, dates, and AND across columns', () => {
  const t = typeOptions(links, s)
  const video = filterRows(links, { type: t.find((x) => /video/i.test(x))! }, s, NOW).map((l) => l.id)
  expect(video).toContain('c')
  expect(ids({ added: '30' })).toEqual(['a'])
  expect(ids({ title: 'rust', tags: 'dev/rust' })).toEqual(['a'])
  expect(ids({})).toEqual(['a', 'b', 'c'])
})

test('tag options include every parent; active count ignores empty values', () => {
  expect(tagOptions(links)).toEqual(['dev', 'dev/rust', 'devops', 'fun'])
  expect(activeFilters({ title: 'x', tags: '', type: 'y' })).toBe(2)
  expect(activeFilters(undefined)).toBe(0)
})
