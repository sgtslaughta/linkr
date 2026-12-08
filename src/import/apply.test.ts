import { describe, expect, it, vi } from 'vitest'

const forced = vi.hoisted(() => ({ queue: [] as string[] }))
vi.mock('../model/ids', async (orig) => {
  const real = await orig<typeof import('../model/ids')>()
  return { newId: (k: 'link' | 'group') => forced.queue.shift() ?? real.newId(k) }
})
import { emptyCollection, type Collection, type Group, type Link } from '../model/types'
import type { ImportResult } from './types'
import { fromCollection } from './file'
import { applyImport, defaultImportName, importSourceTag, planImport } from './apply'

const now = new Date('2026-12-05T10:00:00Z')
const NAME = 'Imported 2026-12-05'
const result = (): ImportResult => ({
  format: 'html',
  skipped: [
    { url: 'javascript:alert(1)', reason: 'Unsafe URL' },
    { url: 'place:sort=8', reason: 'Unsafe URL' },
  ],
  root: {
    name: '',
    links: [],
    groups: [
      { name: 'Unsorted', links: [{ url: 'https://example.com', title: 'Loose' }], groups: [] },
      {
        name: 'Bookmarks bar',
        links: [{ url: 'https://doc.rust-lang.org/std/', title: 'Rust', short: 'rs' }],
        groups: [{ name: 'Empty', links: [], groups: [] }],
      },
    ],
  },
})
const link = (o: Partial<Link>): Link => ({
  id: 'l_00000001',
  url: 'https://example.com',
  title: 'Ex',
  added: 'a',
  updated: 'a',
  ...o,
})
const col = (links: Link[]): Collection => ({
  ...emptyCollection(),
  groups: [{ id: 'G1', name: 'G', added: 'a', updated: 'a', links, groups: [] }],
})
const target = { kind: 'new', name: NAME } as const
const all = (c: Collection): Link[] => {
  const out: Link[] = []
  const walk = (gs: Group[]) =>
    gs.forEach((g) => {
      out.push(...g.links)
      walk(g.groups)
    })
  walk(c.groups)
  return out
}

describe('applyImport', () => {
  it('imports into a new group', () => {
    const c = emptyCollection()
    const s = applyImport(c, result(), target, 'skip', now)
    expect(c.groups[0].name).toBe(NAME)
    expect(c.groups[0].groups.map((g) => g.name)).toEqual(['Unsorted', 'Bookmarks bar'])
    expect(s).toEqual({ added: 2, merged: 0, skipped: 0, groups: 4, unsafe: 2, shortsDropped: 0, dupTitles: [] })
  })
  it('assigns ids and source', () => {
    const c = emptyCollection()
    applyImport(c, result(), target, 'skip', now)
    for (const l of all(c)) {
      expect(l.id).toMatch(/^l_[0-9a-z]{8}$/)
      expect(l.source).toBe('browser-import-2026-12-05')
    }
  })
  it('skip duplicates', () => {
    const c = col([link({ url: 'https://www.example.com/?utm_source=x' })])
    const s = applyImport(c, result(), target, 'skip', now)
    expect(s.skipped).toBe(1)
    expect(all(c).filter((l) => l.url.includes('example.com'))).toHaveLength(1)
  })
  it('merge duplicates', () => {
    const c = col([link({ tags: ['a'] })])
    const r = result()
    r.root.groups[0].links[0] = { url: 'https://example.com', title: 'x', tags: ['b'], desc: 'd' }
    const s = applyImport(c, r, target, 'merge', now)
    expect(c.groups[0].links[0].tags).toEqual(['a', 'b'])
    expect(c.groups[0].links[0].desc).toBe('d')
    expect(s.merged).toBe(1)
  })
  it('keep duplicates', () => {
    const c = col([link({})])
    applyImport(c, result(), target, 'keep', now)
    expect(all(c).filter((l) => l.url === 'https://example.com')).toHaveLength(2)
  })
  it('handles duplicates inside the import', () => {
    const r = result()
    r.root.groups[0].links.push({ url: 'https://example.com/', title: 'again' })
    const s = applyImport(emptyCollection(), r, target, 'skip', now)
    expect(s.added).toBe(2)
    expect(s.skipped).toBe(1)
  })
  it('drops colliding shorts', () => {
    const c = col([link({ url: 'https://other.test', short: 'rs' })])
    const s = applyImport(c, result(), target, 'skip', now)
    expect(s.shortsDropped).toBe(1)
    expect(all(c).find((l) => l.url.includes('rust-lang'))?.short).toBeUndefined()
    expect(c.groups[0].links[0].short).toBe('rs')
  })
  it('imports into an existing group', () => {
    const c = col([])
    applyImport(c, result(), { kind: 'group', groupId: 'G1' }, 'skip', now)
    expect(c.groups).toHaveLength(1)
    expect(c.groups[0].groups.map((g) => g.name)).toEqual(['Unsorted', 'Bookmarks bar'])
  })
  it('keeps ids unique when re-importing the same collection', () => {
    const c = col([link({ id: 'l_aaaaaaaa' })])
    c.groups[0].id = 'g_aaaaaaaa'
    c.trash.push({ item: link({ id: 'l_bbbbbbbb' }), from: 'G1', deleted: 'd' })
    applyImport(c, fromCollection(structuredClone(c)), target, 'keep', now)
    const ids: string[] = []
    const walk = (gs: Group[]) =>
      gs.forEach((g) => {
        ids.push(g.id, ...g.links.map((l) => l.id))
        walk(g.groups)
      })
    walk(c.groups)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('counts a short dropped during merge', () => {
    const c = col([link({}), link({ id: 'l_00000002', url: 'https://other.test', short: 'rs' })])
    const r = result()
    r.root.groups = [
      { name: 'U', links: [{ url: 'https://example.com', title: 'x', short: 'rs' }], groups: [] },
    ]
    const s = applyImport(c, r, target, 'merge', now)
    expect(s.merged).toBe(1)
    expect(s.shortsDropped).toBe(1)
    expect(c.groups[0].links[0].short).toBeUndefined()
  })
  it('retries newId on live and trash collisions', () => {
    const c = col([link({ id: 'l_aaaaaaaa' })])
    c.trash.push({ item: link({ id: 'l_bbbbbbbb', url: 'https://t.test' }), from: 'G1', deleted: 'd' })
    const r = result()
    r.root.groups = [{ name: 'U', links: [{ url: 'https://new.test', title: 'N' }], groups: [] }]
    // new root group, subgroup, then the link: collide with live, trash, then fresh
    forced.queue.push('g_cccccccc', 'g_dddddddd', 'l_aaaaaaaa', 'l_bbbbbbbb', 'l_cccccccc')
    applyImport(c, r, target, 'keep', now)
    const added = c.groups[1].groups[0].links[0]
    expect(added.id).toBe('l_cccccccc')
    const ids = all(c).map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(c.trash[0].item.id).toBe('l_bbbbbbbb')
  })
  it('keeps provided dates', () => {
    const c = emptyCollection()
    const r = result()
    r.root.groups[0].links[0].added = '2020-01-01T00:00:00.000Z'
    applyImport(c, r, target, 'skip', now)
    expect(all(c).find((l) => l.title === 'Loose')?.added).toBe('2020-01-01T00:00:00.000Z')
  })
})

describe('planImport', () => {
  it('does not mutate', () => {
    const c = col([link({})])
    const before = structuredClone(c)
    const s = planImport(c, result(), target, 'keep')
    expect(c).toEqual(before)
    expect(s.added).toBe(2)
  })
})

describe('names', () => {
  it('formats', () => {
    expect(defaultImportName(now)).toBe(NAME)
    expect(importSourceTag('drop', now)).toBe('drop-2026-12-05')
    expect(importSourceTag('linkr', now)).toBe('linkr-import-2026-12-05')
    expect(importSourceTag('html', now)).toBe('browser-import-2026-12-05')
  })
})
