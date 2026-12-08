import { describe, expect, it } from 'vitest'
import { applyChoices, merge3 } from './merge'
import { emptyCollection, ROOT, type Collection, type Group, type Link } from './types'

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

const walkIds = (items: (Link | Group)[]): string[] => items.flatMap((x) =>
  [x.id, ...('links' in x ? walkIds([...(x as Group).links, ...(x as Group).groups]) : [])])
const treeIds = (c: Collection) => walkIds(c.groups)
const trashIds = (c: Collection) => walkIds(c.trash.map((e) => e.item))

/** Invariant: no id is both live and trashed, and no id is trashed twice. */
function expectTrashDisjoint(c: Collection) {
  const live = new Set(treeIds(c))
  const trashed = trashIds(c)
  expect(trashed.filter((id) => live.has(id))).toEqual([])
  expect(trashed.length).toBe(new Set(trashed).size)
}

/** No loss: every id seen in base, mine or theirs is live or trashed, except ids legitimately `gone`. */
function expectNoLoss(sides: Collection[], merged: Collection, gone: string[] = []) {
  const kept = new Set([...treeIds(merged), ...trashIds(merged), ...gone])
  const all = new Set(sides.flatMap((c) => [...treeIds(c), ...trashIds(c)]))
  expect([...all].filter((id) => !kept.has(id))).toEqual([])
  expectTrashDisjoint(merged)
}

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
    expectNoLoss([base(), m, t], merged)
    const del = applyChoices(merged, conflicts, { 'l1:delete-edit': 'mine' })
    expect(ids(del)).toEqual(['l2'])
    expectTrashDisjoint(del)
    expect(ids(applyChoices(merged, conflicts, { 'l1:delete-edit': 'theirs' }))).toEqual(['l1', 'l2'])
  })

  it('deletes an item deleted on one side and unchanged on the other', () => {
    const t = base(); G(t).links.pop()
    const { merged, conflicts } = merge3(base(), base(), t)
    expect(conflicts).toEqual([])
    expect(ids(merged)).toEqual(['l1'])
    expectNoLoss([base(), t], merged, ['l2'])
  })

  it('keeps a group deleted by one side when the other added a child, and flags it', () => {
    const m = coll()
    const t = base(); G(t).links.push(link('l3'))
    const { merged, conflicts } = merge3(base(), m, t)
    expect(ids(merged)).toEqual(['l1', 'l2', 'l3'])
    expectNoLoss([base(), m, t], merged)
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
    expectNoLoss([base(), m, t], merged)
  })

  it('merges trash three-way by item id', () => {
    const b = base(); b.trash.push({ item: link('a'), from: 'G', deleted: T0 })
    const m = structuredClone(b); m.trash = [] // purged on mine
    const t = structuredClone(b); t.trash.push({ item: link('b'), from: 'G', deleted: T1 })
    const { merged } = merge3(b, m, t)
    expect(merged.trash.map((e) => e.item.id)).toEqual(['b'])
    expectNoLoss([b, m, t], merged, ['a'])
  })

  it('breaks parent cycles created by crossing group moves', () => {
    const b = coll(group('A'), group('B'))
    const m = coll(group('B', [], [group('A')])) // A into B
    const t = coll(group('A', [], [group('B')])) // B into A
    const { merged } = merge3(b, m, t)
    expect(merged.groups.map((g) => g.id)).toEqual(['B'])
    expect(G(merged, 'B').groups.map((g) => g.id)).toEqual(['A'])
    expectNoLoss([b, m, t], merged)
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
    expectNoLoss([b, m, t], merged)
  })

  it('loses no link when a trashed group is kept, and choosing delete re-trashes the subtree', () => {
    const m = coll(); m.trash.push({ item: group('G', [link('l1'), link('l2')]), from: ROOT, deleted: T1 })
    const t = base(); G(t).links.push(link('l3'))
    const { merged, conflicts } = merge3(base(), m, t)
    expect(ids(merged)).toEqual(['l1', 'l2', 'l3'])
    expect(merged.trash).toEqual([])
    expectNoLoss([base(), m, t], merged)
    const chosen = applyChoices(merged, conflicts, { 'G:delete-edit': 'mine' })
    expect(chosen.groups).toEqual([])
    expect(trashIds(chosen)).toEqual(['G', 'l1', 'l2', 'l3'])
    expectNoLoss([merged], chosen)
  })

  it('preserves where an undeleted item sat when weaving orders', () => {
    const b = coll(group('G', [link('l1'), link('l2'), link('l3')]))
    const m = structuredClone(b); G(m).links.splice(1, 1)
    const t = structuredClone(b); G(t).links[1].title = 'edited'
    expect(ids(merge3(b, m, t).merged)).toEqual(['l1', 'l2', 'l3'])
  })

  it('trashed on mine, edited on theirs: one l1, live until deleted, then trashed once', () => {
    const m = base(); m.trash.push({ item: G(m).links.shift()!, from: 'G', deleted: T1 })
    const t = base(); G(t).links[0].title = 'edited'
    const { merged, conflicts } = merge3(base(), m, t)
    expect(ids(merged)).toEqual(['l1', 'l2'])
    expect(trashIds(merged)).toEqual([])
    expectNoLoss([base(), m, t], merged)
    const del = applyChoices(merged, conflicts, { 'l1:delete-edit': 'mine' })
    expect(ids(del)).toEqual(['l2'])
    expect(trashIds(del)).toEqual(['l1'])
    expectNoLoss([merged], del)
  })

  it('mine trashes G{l1,l2}, theirs moves l1 to H: l1 live in H only', () => {
    const b = base(); b.groups.push(group('H'))
    const m = structuredClone(b); m.trash.push({ item: m.groups.shift()!, from: ROOT, deleted: T1 })
    const t = structuredClone(b); G(t, 'H').links.push(G(t).links.shift()!)
    const { merged, conflicts } = merge3(b, m, t)
    expect(merged.groups.map((g) => g.id)).toEqual(['H'])
    expect(ids(merged, 'H')).toEqual(['l1'])
    expect(trashIds(merged)).toEqual(['G', 'l2'])
    expect(conflicts.map((c) => c.key)).toEqual(['l1:delete-edit'])
    expectNoLoss([b, m, t], merged)
  })

  it('keeps unchanged base children of a group kept by delete-edit', () => {
    const b = coll(group('G', [link('l1')]), group('H'))
    const m = coll(group('H')) // G removed entirely, not trashed
    const t = coll(group('H', [], [group('G', [link('l1'), link('l3')])]))
    const { merged, conflicts } = merge3(b, m, t)
    expect(merged.groups.map((g) => g.id)).toEqual(['H'])
    expect(G(merged, 'H').groups[0].links.map((l) => l.id)).toEqual(['l1', 'l3'])
    expect(conflicts.map((c) => c.key)).toEqual(['G:delete-edit'])
    expectNoLoss([b, m, t], merged)
  })
})
