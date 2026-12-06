import { expect, test } from 'vitest'
import { DEFAULT_SETTINGS, type Link } from '../model/types'
import { bucketLinks } from './lens'

let n = 0
const l = (url: string, extra: Partial<Link> = {}): Link => ({ id: `l${n++}`, url, title: url, added: '', updated: '', ...extra })
const gh1 = l('https://github.com/a')
const gh2 = l('https://www.github.com/b')
const mdn = l('https://developer.mozilla.org/x')
const S = DEFAULT_SETTINGS

test('domain buckets: sorted by label, www stripped, unparseable last as No domain', () => {
  const b = bucketLinks([gh1, gh2, mdn], 'domain', S)
  expect(b.map((x) => x.label)).toEqual(['developer.mozilla.org', 'github.com'])
  expect(b.map((x) => x.links.length)).toEqual([1, 2])
  const bad = l('nope <b>x</b>')
  const b2 = bucketLinks([bad, gh1], 'domain', S)
  expect(b2.at(-1)).toMatchObject({ key: '', label: 'No domain', links: [bad] })
})

test('tag buckets: a link in two tags appears in both; untagged last as No tag', () => {
  const ab = l('https://a.test/', { tags: ['b', 'a'] })
  const none = l('https://c.test/')
  const b = bucketLinks([none, ab], 'tag', S)
  expect(b.map((x) => x.label)).toEqual(['a', 'b', 'No tag'])
  expect(b[0].links).toEqual([ab])
  expect(b[1].links).toEqual([ab])
  expect(b[2]).toMatchObject({ key: '', links: [none] })
})

test('type buckets use type names; unknown is Other, last', () => {
  const x = l('https://unknown.test/')
  const b = bucketLinks([x, gh1, mdn, l('https://z.test/', { type: 'zzz' })], 'type', S)
  expect(b.map((x) => x.label)).toEqual(['Docs', 'Repository', 'Zzz', 'Other'])
  expect(b.map((x) => x.key)).toEqual(['docs', 'repo', 'zzz', ''])
})

test('10k links bucket fast (loose guard)', () => {
  const many = Array.from({ length: 10_000 }, (_, i) => l(`https://h${i % 300}.example.com/${i}`, { tags: [`t${i % 50}`, 'all'] }))
  for (const by of ['domain', 'tag', 'type'] as const) {
    const t = performance.now()
    bucketLinks(many, by, S)
    if (process.env.PERF) expect(performance.now() - t).toBeLessThan(200)
  }
})
