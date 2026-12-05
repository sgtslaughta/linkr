import { beforeEach, describe, expect, it } from 'vitest'
import { merge3 } from './merge'
import { deleteForever, emptyTrash, purgeExpired, restoreItem, trashItem } from './trash'
import { emptyCollection, ROOT, type Collection, type Group, type Link } from './types'

const T0 = '2026-01-01T00:00:00Z'
const now = new Date('2026-12-05T00:00:00Z')
const link = (id: string): Link => ({ id, url: `https://${id}.test`, title: id, added: T0, updated: T0 })
const group = (id: string, links: Link[] = []): Group => ({ id, name: id, added: T0, updated: T0, links, groups: [] })
const G = (c: Collection, id: string) => c.groups.find((g) => g.id === id)
const linkIds = (g?: Group) => g?.links.map((l) => l.id)

let c: Collection
beforeEach(() => {
  c = { ...emptyCollection(), groups: [group('G1', [link('l1'), link('l2')]), group('G2')] }
})

describe('trashItem', () => {
  it('moves a link to the front of trash with its parent and time', () => {
    trashItem(c, 'l1', now)
    expect(linkIds(G(c, 'G1'))).toEqual(['l2'])
    expect(c.trash[0]).toEqual({ item: link('l1'), from: 'G1', deleted: '2026-12-05T00:00:00.000Z' })
  })

  it('records ROOT for a top-level group and throws for unknown ids', () => {
    trashItem(c, 'G2')
    expect(G(c, 'G2')).toBeUndefined()
    expect(c.trash[0].from).toBe(ROOT)
    expect(() => trashItem(c, 'nope')).toThrow('Item not found: nope')
  })
})

describe('restoreItem', () => {
  it('returns a link to the end of its group', () => {
    trashItem(c, 'l1', now)
    expect(restoreItem(c, 'l1')).toBe('G1')
    expect(linkIds(G(c, 'G1'))).toEqual(['l2', 'l1'])
    expect(c.trash).toEqual([])
  })

  it('puts a link whose group is gone into one reused top-level Restored group', () => {
    trashItem(c, 'l1', now)
    trashItem(c, 'l2', now)
    trashItem(c, 'G1', now)
    const gid = restoreItem(c, 'l1')
    const restored = c.groups.filter((g) => g.name === 'Restored')
    expect(restored).toHaveLength(1)
    expect(gid).toBe(restored[0].id)
    expect(restoreItem(c, 'l2')).toBe(gid)
    expect(c.groups.filter((g) => g.name === 'Restored')).toHaveLength(1)
    expect(linkIds(restored[0])).toEqual(['l1', 'l2'])
  })

  it('returns a group to the top level and drops a stale entry for a live id', () => {
    trashItem(c, 'G2', now)
    expect(restoreItem(c, 'G2')).toBeNull()
    expect(c.groups.map((g) => g.id)).toEqual(['G1', 'G2'])
    c.trash.unshift({ item: link('l1'), from: 'G2', deleted: now.toISOString() })
    expect(restoreItem(c, 'l1')).toBe('G1')
    expect(c.trash).toEqual([])
    expect(linkIds(G(c, 'G1'))).toEqual(['l1', 'l2'])
  })

  it('returns null for an id not in trash', () => {
    expect(restoreItem(c, 'nope')).toBeNull()
  })
})

describe('purge', () => {
  const entry = (id: string, deleted: string) => ({ item: link(id), from: 'G1', deleted })

  it('drops entries older than 30 days and keeps unparsable dates', () => {
    c.trash = [entry('a', '2026-11-04T00:00:00Z'), entry('b', '2026-11-06T00:00:00Z'), entry('x', 'junk')]
    const out = purgeExpired(c, now)
    expect(out.trash.map((e) => e.item.id)).toEqual(['b', 'x'])
    expect(c.trash).toHaveLength(3) // pure
  })

  it('returns the same object when nothing expired', () => {
    c.trash = [entry('b', '2026-11-06T00:00:00Z')]
    expect(purgeExpired(c, now)).toBe(c)
  })

  it('deleteForever removes one entry; emptyTrash removes all', () => {
    trashItem(c, 'l1', now)
    trashItem(c, 'l2', now)
    deleteForever(c, 'l1')
    expect(c.trash.map((e) => e.item.id)).toEqual(['l2'])
    emptyTrash(c)
    expect(c.trash).toEqual([])
  })
})

describe('merge with trash', () => {
  it('a restore on one side wins over the untouched trash entry on the other', () => {
    const base = structuredClone(c)
    trashItem(base, 'l1', now)
    const mine = structuredClone(base)
    restoreItem(mine, 'l1')
    const theirs = structuredClone(base)
    for (const [m, t] of [[mine, theirs], [theirs, mine]]) {
      const { merged } = merge3(base, m, t)
      expect(linkIds(G(merged, 'G1'))).toEqual(['l2', 'l1'])
      expect(merged.trash).toEqual([])
    }
  })
})
