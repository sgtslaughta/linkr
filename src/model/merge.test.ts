import { describe, expect, it } from 'vitest'
import { applyChoices, merge3 } from './merge'
import { emptyCollection, type Collection, type Group, type Link } from './types'

const T0 = '2026-01-01T00:00:00Z'
const T1 = '2026-01-02T00:00:00Z'
const T2 = '2026-01-03T00:00:00Z'

const link = (id: string, extra: Partial<Link> = {}): Link => ({
  id, url: `https://${id}.test`, title: id, added: T0, updated: T0, ...extra,
})
const group = (id: string, links: Link[] = [], groups: Group[] = []): Group => ({
  id, name: id, added: T0, updated: T0, links, groups,
})
const coll = (...groups: Group[]): Collection => ({ ...emptyCollection(), groups })

/** base: G{l1,l2} */
const base = () => coll(group('G', [link('l1'), link('l2')]))
const G = (c: Collection, id = 'G') => c.groups.find((g) => g.id === id)!
const L = (c: Collection, gid: string, lid: string) => G(c, gid).links.find((l) => l.id === lid)
const ids = (c: Collection, gid = 'G') => G(c, gid).links.map((l) => l.id)

describe('merge3', () => {
  it('applies non-overlapping edits from both sides', () => {
    const m = base(); G(m).links[0].title = 'mine'
    const t = base(); G(t).links[1].title = 'theirs'
    const { merged, conflicts } = merge3(base(), m, t)
    expect(conflicts).toEqual([])
    expect(L(merged, 'G', 'l1')!.title).toBe('mine')
    expect(L(merged, 'G', 'l2')!.title).toBe('theirs')
  })

  it('flags same-field edits as a conflict, keeps mine, applyChoices can pick theirs', () => {
    const m = base(); G(m).links[0].title = 'mine'
    const t = base(); G(t).links[0].title = 'theirs'
    const { merged, conflicts } = merge3(base(), m, t)
    expect(conflicts).toEqual([
      { key: 'l1:title', id: 'l1', kind: 'field', field: 'title', mine: 'mine', theirs: 'theirs' },
    ])
    expect(L(merged, 'G', 'l1')!.title).toBe('mine')
    const chosen = applyChoices(merged, conflicts, { 'l1:title': 'theirs' })
    expect(L(chosen, 'G', 'l1')!.title).toBe('theirs')
    expect(L(merged, 'G', 'l1')!.title).toBe('mine')
  })

  it('merges a move and a field edit independently', () => {
    const b = base(); b.groups.push(group('H'))
    const m = structuredClone(b); G(m, 'H').links.push({ ...G(m).links.shift()!, updated: T1 })
    const t = structuredClone(b); Object.assign(G(t).links[0], { desc: 'new desc', updated: T2 })
    const { merged, conflicts } = merge3(b, m, t)
    expect(conflicts).toEqual([])
    expect(ids(merged)).toEqual(['l2'])
    expect(L(merged, 'H', 'l1')).toMatchObject({ desc: 'new desc', updated: T2 })
  })

  it('keeps an item deleted on one side but edited on the other (delete-edit)', () => {
    const m = base(); G(m).links.shift()
    const t = base(); G(t).links[0].title = 'edited'
    const { merged, conflicts } = merge3(base(), m, t)
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0]).toMatchObject({ key: 'l1:delete-edit', id: 'l1', kind: 'delete-edit', mine: null })
    expect(L(merged, 'G', 'l1')!.title).toBe('edited')
    expect(ids(applyChoices(merged, conflicts, { 'l1:delete-edit': 'mine' }))).toEqual(['l2'])
    expect(ids(applyChoices(merged, conflicts, { 'l1:delete-edit': 'theirs' }))).toEqual(['l1', 'l2'])
  })

  it('deletes an item deleted on one side and unchanged on the other', () => {
    const t = base(); G(t).links.pop()
    const { merged, conflicts } = merge3(base(), base(), t)
    expect(conflicts).toEqual([])
    expect(ids(merged)).toEqual(['l1'])
  })

  it('keeps a group deleted by one side when the other added a child, and flags it', () => {
    const m = coll()
    const t = base(); G(t).links.push(link('l3'))
    const { merged, conflicts } = merge3(base(), m, t)
    expect(ids(merged)).toEqual(['l3'])
    expect(conflicts).toEqual([
      expect.objectContaining({ key: 'G:delete-edit', id: 'G', kind: 'delete-edit', mine: null }),
    ])
  })

  it('takes the order of the only side that reordered', () => {
    const t = base(); G(t).links.reverse()
    expect(ids(merge3(base(), base(), t).merged)).toEqual(['l2', 'l1'])
  })

  it('keeps links added by both sides, mine first', () => {
    const m = base(); G(m).links.push(link('l3'))
    const t = base(); G(t).links.push(link('l4'))
    const { merged, conflicts } = merge3(base(), m, t)
    expect(conflicts).toEqual([])
    expect(ids(merged)).toEqual(['l1', 'l2', 'l3', 'l4'])
  })

  it('uses mine order then appends theirs new ids when both reordered', () => {
    const b = coll(group('G', [link('l1'), link('l2'), link('l3')]))
    const m = structuredClone(b); G(m).links.reverse()
    const t = structuredClone(b); G(t).links = [G(t).links[1], G(t).links[0], G(t).links[2], link('l4')]
    expect(ids(merge3(b, m, t).merged)).toEqual(['l3', 'l2', 'l1', 'l4'])
  })

  it('does not mutate inputs', () => {
    const b = base(); const m = base(); const t = base()
    G(m).links[0].title = 'x'; G(t).links.push(link('l3'))
    const snap = structuredClone([b, m, t])
    const { merged, conflicts } = merge3(b, m, t)
    applyChoices(merged, conflicts, {})
    expect([b, m, t]).toEqual(snap)
  })

  it('compares arrays by value and merges unchanged tags without conflict', () => {
    const b = coll(group('G', [link('l1', { tags: ['a'] })]))
    const m = structuredClone(b); G(m).links[0].tags = ['a']
    const t = structuredClone(b); G(t).links[0].tags = ['a', 'b']
    const { merged, conflicts } = merge3(b, m, t)
    expect(conflicts).toEqual([])
    expect(L(merged, 'G', 'l1')!.tags).toEqual(['a', 'b'])
  })

  it('takes the later updated timestamp instead of conflicting', () => {
    const m = base(); Object.assign(G(m).links[0], { title: 'x', updated: T2 })
    const t = base(); Object.assign(G(t).links[0], { desc: 'y', updated: T1 })
    const { merged, conflicts } = merge3(base(), m, t)
    expect(conflicts).toEqual([])
    expect(L(merged, 'G', 'l1')).toMatchObject({ title: 'x', desc: 'y', updated: T2 })
  })

  it('lets mine win when both moved the same item', () => {
    const b = coll(group('G', [link('l1')]), group('H'), group('K'))
    const m = structuredClone(b); G(m, 'H').links.push(G(m).links.pop()!)
    const t = structuredClone(b); G(t, 'K').links.push(G(t).links.pop()!)
    const { merged, conflicts } = merge3(b, m, t)
    expect(conflicts).toEqual([])
    expect(ids(merged, 'H')).toEqual(['l1'])
    expect(ids(merged, 'K')).toEqual([])
  })

  it('never re-adds an id that is in the other side trash', () => {
    const m = base(); G(m).links.push(link('l3'))
    const t = base(); t.trash.push({ item: group('X', [link('l3')]), from: 'G', deleted: T1 })
    const { merged } = merge3(base(), m, t)
    expect(ids(merged)).toEqual(['l1', 'l2'])
  })

  it('merges trash three-way by item id', () => {
    const b = base(); b.trash.push({ item: link('a'), from: 'G', deleted: T0 })
    const m = structuredClone(b); m.trash = [] // purged on mine
    const t = structuredClone(b); t.trash.push({ item: link('b'), from: 'G', deleted: T1 })
    expect(merge3(b, m, t).merged.trash.map((e) => e.item.id)).toEqual(['b'])
  })

  it('breaks parent cycles created by crossing group moves', () => {
    const b = coll(group('A'), group('B'))
    const m = coll(group('B', [], [group('A')])) // A into B
    const t = coll(group('A', [], [group('B')])) // B into A
    const { merged } = merge3(b, m, t)
    expect(merged.groups.map((g) => g.id)).toEqual(['B'])
    expect(G(merged, 'B').groups.map((g) => g.id)).toEqual(['A'])
  })

  it('merges settings per key with id settings', () => {
    const m = base(); m.settings.openTabsConfirmAbove = 5; m.settings.autosave = false
    const t = base(); t.settings.openTabsConfirmAbove = 9; t.settings.iconService = 'none'
    const { merged, conflicts } = merge3(base(), m, t)
    expect(merged.settings).toMatchObject({ openTabsConfirmAbove: 5, autosave: false, iconService: 'none' })
    expect(conflicts).toEqual([{
      key: 'settings:openTabsConfirmAbove', id: 'settings', kind: 'field',
      field: 'openTabsConfirmAbove', mine: 5, theirs: 9,
    }])
    const chosen = applyChoices(merged, conflicts, { 'settings:openTabsConfirmAbove': 'theirs' })
    expect(chosen.settings.openTabsConfirmAbove).toBe(9)
  })

  it('keeps an item restored from trash on one side (base trash is not a tombstone)', () => {
    const b = base(); b.trash.push({ item: link('l9'), from: 'G', deleted: T0 })
    const m = structuredClone(b)
    const t = structuredClone(b); t.trash = []; G(t).links.push(link('l9'))
    const { merged } = merge3(b, m, t)
    expect(ids(merged)).toEqual(['l1', 'l2', 'l9'])
    expect(merged.trash).toEqual([])
  })

  it('loses no link when a trashed group is kept, and choosing delete re-trashes the subtree', () => {
    const m = coll(); m.trash.push({ item: group('G', [link('l1'), link('l2')]), from: '__root__', deleted: T1 })
    const t = base(); G(t).links.push(link('l3'))
    const { merged, conflicts } = merge3(base(), m, t)
    const linksIn = (c: Collection) => [...c.groups, ...c.trash.map((e) => e.item as Group)]
      .flatMap((g) => g.links.map((l) => l.id)).sort()
    expect(linksIn(merged)).toEqual(['l1', 'l2', 'l3'])
    const chosen = applyChoices(merged, conflicts, { 'G:delete-edit': 'mine' })
    expect(chosen.groups).toEqual([])
    expect(linksIn(chosen)).toEqual(['l1', 'l2', 'l3'])
  })

  it('preserves where an undeleted item sat when weaving orders', () => {
    const b = coll(group('G', [link('l1'), link('l2'), link('l3')]))
    const m = structuredClone(b); G(m).links.splice(1, 1)
    const t = structuredClone(b); G(t).links[1].title = 'edited'
    expect(ids(merge3(b, m, t).merged)).toEqual(['l1', 'l2', 'l3'])
  })
})
