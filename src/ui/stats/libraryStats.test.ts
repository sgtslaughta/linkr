import { expect, test } from 'vitest'
import { emptyCollection, type Collection, type Group, type Link } from '../../model/types'
import { cachedStats, cumulative, libraryStats, monthDelta } from './libraryStats'

let n = 0
const link = (p: Partial<Link> = {}): Link =>
  ({ id: `l${++n}`, url: `https://example.com/${n}`, title: `L${n}`, added: '2026-11-02T10:00:00', updated: '2026-11-02T10:00:00', ...p }) as Link
const group = (name: string, links: Link[], groups: Group[] = []): Group =>
  ({ id: `g-${name}`, name, added: '2026-01-01', updated: '2026-01-01', links, groups }) as Group
const lib = (groups: Group[], trash: Collection['trash'] = []): Collection => ({ ...emptyCollection(), groups, trash })
const NOW = new Date('2026-12-06T12:00:00')

test('totals: archived and trashed are counted apart from links', () => {
  const c = lib(
    [group('A', [link({ pinned: true, tags: ['x'] }), link({ archived: true, pinned: true, tags: ['y'] })], [group('Empty', [])])],
    [
      { item: link(), from: 'g-A', deleted: '2026-12-01' },
      { item: group('Old', [link(), link()], [group('Sub', [link()])]), from: '__root__', deleted: '2026-12-01' },
    ],
  )
  const s = libraryStats(c, NOW)
  expect(s).toMatchObject({ links: 1, groups: 2, tags: 1, pinned: 1, archived: 1, trashed: 4, untagged: 0, emptyGroups: 1 })
})

test('month bins span a year boundary; prior is null without older links', () => {
  const now = new Date('2026-01-15T12:00:00')
  const c = lib([group('A', [link({ added: '2026-01-02T10:00:00' }), link({ added: '2025-12-31T10:00:00' }), link({ added: '2025-02-01T10:00:00' })])])
  const s = libraryStats(c, now)
  expect(s.months).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1])
  expect(s.monthStarts[0]).toEqual(new Date(2025, 1, 1))
  expect(s.monthStarts[11]).toEqual(new Date(2026, 0, 1))
  expect(s.prior).toBeNull()
  const older = libraryStats(lib([group('A', [link({ added: '2024-06-01T10:00:00' }), link({ added: '2023-01-01T10:00:00' })])]), now)
  expect(older.prior).toBe(1) // 2023 is outside the prior 12 months but proves there is history
})

test('top tags and domains: count desc, ties by name, at most five', () => {
  const tagged = (tags: string[], url = 'https://b.com/x') => link({ tags, url })
  const c = lib([group('A', [
    tagged(['z', 'a']), tagged(['z', 'b']), tagged(['m']), tagged(['c']), tagged(['d']), tagged(['e']),
    link({ url: 'https://www.a.com/1' }), link({ url: 'https://a.com/2' }),
  ])])
  const s = libraryStats(c, NOW)
  expect(s.topTags.map((t) => t.key)).toEqual(['z', 'a', 'b', 'c', 'd'])
  expect(s.topTags[0].count).toBe(2)
  expect(s.topDomains.map((d) => [d.key, d.count])).toEqual([['b.com', 6], ['a.com', 2]])
  expect(s.topDomains[1].link.url).toBe('https://www.a.com/1')
  expect(s.untagged).toBe(2)
})

test('types, last added and duplicates', () => {
  const newest = link({ url: 'https://github.com/x/y', added: '2026-12-05T09:00:00' })
  const c = lib([group('A', [link({ url: 'https://youtube.com/w' }), link({ url: 'https://youtube.com/w/' })], [group('B', [newest])])])
  const s = libraryStats(c, NOW)
  expect(s.types).toEqual([{ key: 'video', count: 2 }, { key: 'repo', count: 1 }])
  expect(s.last).toEqual({ link: newest, groupId: 'g-B' })
  expect(s.duplicates).toBe(1)
})

test('monthDelta: this month vs last', () => {
  const m = (prev: number, now: number) => [...new Array<number>(10).fill(0), prev, now]
  expect(monthDelta(m(8, 10))).toEqual({ dir: 'up', now: 10, prev: 8, pct: 25 })
  expect(monthDelta(m(10, 8))).toEqual({ dir: 'down', now: 8, prev: 10, pct: -20 })
  expect(monthDelta(m(4, 4))).toEqual({ dir: 'flat', now: 4, prev: 4, pct: 0 })
  expect(monthDelta(m(0, 3))).toEqual({ dir: 'up', now: 3, prev: 0, pct: null })
  expect(monthDelta(m(0, 0))).toEqual({ dir: 'flat', now: 0, prev: 0, pct: 0 })
  expect(monthDelta(m(3, 4)).pct).toBeCloseTo(33.33, 2)
})

test('cumulative: library size at the end of each month', () => {
  expect(cumulative(10, [1, 0, 2, 3])).toEqual([5, 5, 7, 10])
  expect(cumulative(0, [0, 0, 0])).toEqual([0, 0, 0])
  expect(cumulative(4, [0, 1])).toEqual([3, 4]) // the last month always ends at `links`
})

test('cachedStats is memoized on collection identity', () => {
  const c = lib([group('A', [link()])])
  expect(cachedStats(c)).toBe(cachedStats(c))
  expect(cachedStats({ ...c })).not.toBe(cachedStats(c))
})

test('10k links compute well under budget', () => {
  const groups = Array.from({ length: 100 }, (_, g) =>
    group(`G${g}`, Array.from({ length: 100 }, (_, i) =>
      link({ url: `https://host${i % 300}.example/${g}/${i}`, tags: [`t${i % 40}`, `dev/${g % 7}`], added: new Date(2025, (g + i) % 24, 1 + (i % 27)).toISOString() }))))
  const c = lib(groups)
  libraryStats(c, NOW) // warm up
  const t = performance.now()
  const s = libraryStats(c, NOW)
  const ms = performance.now() - t
  if (process.env.PERF) expect(ms).toBeLessThan(150) // target < 30 ms; run via npm run test:perf
  expect(s.links).toBe(10_000)
})
