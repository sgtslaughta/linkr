import { describe, expect, it } from 'vitest'
import { emptyCollection } from '../model/types'
import type { Collection, Group, Link } from '../model/types'
import { search } from './engine'
import { groupExists } from './filter'

const now = new Date('2026-12-05T00:00:00Z')
const mk = (id: string, title: string, url: string, added: string, extra: Partial<Link> = {}): Link => ({
  id, title, url, added, updated: added, ...extra,
})
const grp = (id: string, name: string, links: Link[], groups: Group[] = []): Group => ({
  id, name, added: '2020-01-01T00:00:00Z', updated: '2020-01-01T00:00:00Z', links, groups,
})

function fixture(): Collection {
  const c = emptyCollection()
  c.groups = [
    grp('dev', 'Dev', [
      mk('rust', 'Rust std docs', 'https://doc.rust-lang.org/std/', '2026-11-20T00:00:00Z', { short: 'rs', tags: ['dev/rust'] }),
      mk('mdn', 'MDN', 'https://developer.mozilla.org', '2025-01-01T00:00:00Z', { tags: ['dev/frontend'], pinned: true }),
    ], [grp('rg', 'Rust', [mk('crates', 'Crates', 'https://crates.io', '2024-01-01T00:00:00Z', { tags: ['dev/rust'] })])]),
    grp('games', 'Games', [
      mk('steam', 'Steam', 'https://store.steampowered.com', '2023-05-01T00:00:00Z'),
      mk('old', 'Old rust blog', 'https://old.example.com', '2022-01-01T00:00:00Z', { archived: true }),
    ]),
  ]
  c.trash = [{ item: mk('tr', 'rust trash', 'https://trash.example.com', '2022-01-01T00:00:00Z'), from: 'games', deleted: '2026-01-01T00:00:00Z' }]
  return c
}
const bigLinks = () =>
  Array.from({ length: 10_000 }, (_, i) =>
    mk(`l${i}`, `Item ${i} widget`, `https://site${i % 50}.example.com/p/${i}`, '2026-01-01T00:00:00Z', { tags: [`t${i % 20}`] }))
const titles =(q: string, c = fixture()) => search(c, q, now).hits.map((h) => h.link.title)

describe('search', () => {
  it('filters by hierarchical tag', () => {
    expect(titles('tag:dev')).toEqual(['Rust std docs', 'MDN', 'Crates'])
    expect(titles('tag:dev/rust')).toEqual(['Rust std docs', 'Crates'])
  })
  it('ranks short first and tolerates typos', () => {
    expect(titles('rs')[0]).toBe('Rust std docs')
    expect(titles('rusr')).toContain('Rust std docs')
  })

  it('a typed catalog number finds its shortname: the theme prefix LR- is decoration (P2-005)', () => {
    expect(titles('LR-RS')[0]).toBe('Rust std docs')
    expect(titles('lr-rs')[0]).toBe('Rust std docs')
  })

  it('filters by type and domain', () => {
    expect(titles('type:docs')).toEqual(['Rust std docs', 'MDN'])
    expect(titles('domain:steampowered.com')).toEqual(['Steam'])
  })
  it('filters by group name', () => {
    expect(titles('in:Dev')).toEqual(['Rust std docs', 'MDN', 'Crates'])
    expect(titles('in:rust')).toEqual(['Crates'])
  })
  it('in:#<id> is exactly that group: its own links, not its subgroups (review I5)', () => {
    expect(titles('in:#dev')).toEqual(['Rust std docs', 'MDN'])
    expect(titles('in:#rg')).toEqual(['Crates'])
    expect(titles('in:#Dev')).toEqual([]) // an id, not a name
  })
  it('in:#Name reaches a group whose name starts with "#" when no id matches (P3-050)', () => {
    const c = fixture()
    c.groups.push(grp('h1', '#Inbox', [mk('ib', 'Inbox item', 'https://inbox.example.com', '2026-01-01T00:00:00Z')]))
    expect(titles('in:#Inbox', c)).toEqual(['Inbox item'])
    expect(titles('in:#inbox', c)).toEqual(['Inbox item'])
    expect(titles('in:#dev', c)).toEqual(['Rust std docs', 'MDN']) // an id still wins
    expect(groupExists(c, '#Inbox')).toBe(true)
    expect(groupExists(c, '#dev')).toBe(true)
    expect(groupExists(c, 'rust')).toBe(true)
    expect(groupExists(c, '#Nope')).toBe(false)
  })
  it('filters by pinned and dates', () => {
    expect(titles('is:pinned')).toEqual(['MDN'])
    expect(titles('added:>30d')).toEqual(['Rust std docs'])
    expect(titles('added:<2025-06-01')).toEqual(['MDN', 'Crates', 'Steam'])
  })
  it('hides archived and trash unless is:archived', () => {
    expect(titles('rust')).not.toContain('Old rust blog')
    expect(titles('rust')).not.toContain('rust trash')
    expect(titles('rust is:archived')).toEqual(['Old rust blog'])
  })
  it('reports errors, limit, total and path', () => {
    expect(search(fixture(), 'added:soon', now).errors).toHaveLength(1)
    const r = search(fixture(), 'tag:dev', now, 1)
    expect(r.hits).toHaveLength(1)
    expect(r.total).toBe(3)
    expect(search(fixture(), 'tag:dev', now).hits[2].path).toBe('Dev / Rust')
  })
  it('matches same UTC day and updated filter', () => {
    expect(titles('added:2026-11-20')).toEqual(['Rust std docs'])
    expect(titles('updated:<2025-06-01')).toEqual(['MDN', 'Crates', 'Steam'])
  })
  it('combines is:archived and is:pinned', () => {
    expect(titles('is:archived is:pinned')).toEqual([])
    const c = fixture()
    c.groups[1].links[1].pinned = true
    expect(titles('is:archived is:pinned', c)).toEqual(['Old rust blog'])
  })
  it('domain matches subdomains', () => {
    expect(titles('domain:rust-lang.org')).toEqual(['Rust std docs'])
  })
  it('moves exact short first even when another link scores higher', () => {
    const c = emptyCollection()
    c.groups = [grp('g', 'G', [
      mk('a', 'Alpha', 'https://a.example.com', '2026-01-01T00:00:00Z', { short: 'go' }),
      mk('b', 'go go', 'https://go.example.com/go', '2026-01-01T00:00:00Z', { tags: ['go'] }),
    ])]
    expect(titles('go', c)).toEqual(['Alpha', 'go go'])
  })
  it('builds a 10,000-link index in under 1500 ms', () => {
    const c = emptyCollection()
    c.groups = [grp('big', 'Big', bigLinks())]
    const t = performance.now()
    search(c, 'widget', now)
    if (process.env.PERF) expect(performance.now() - t).toBeLessThan(1500)
  })
  it('searches 10,000 links in under 200 ms', () => {
    const c = emptyCollection()
    c.groups = [grp('big', 'Big', bigLinks())]
    search(c, 'widget', now) // builds index
    const t = performance.now()
    const r = search(c, 'widget item tag:t3', now, 50)
    if (process.env.PERF) expect(performance.now() - t).toBeLessThan(200)
    expect(r.total).toBeGreaterThan(0)
  })
})
