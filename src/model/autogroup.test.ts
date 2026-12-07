import { describe, expect, it } from 'vitest'
import { applyAutoGroup, planAutoGroup } from './autogroup'
import { addGroup, addLink, findGroup } from './tree'
import { emptyCollection, type Collection } from './types'
import { useLibrary } from '../store/library'

const GH = 'https://github.com/'
const mk = () => {
  const c: Collection = emptyCollection()
  const g = addGroup(c, null, 'G')
  const L = (gid: string, id: string, url: string, archived = false) => {
    const lid = addLink(c, gid, { url, title: id, archived })
    return lid
  }
  return { c, g, L }
}
const titles = (c: Collection, id: string) => findGroup(c, id)!.links.map((l) => l.title)

describe('autogroup', () => {
  it('buckets by domain on a group, archived never moves', () => {
    const { c, g, L } = mk()
    L(g, 'a', GH + 'a'); L(g, 'b', GH + 'b'); L(g, 'c', 'https://mdn.dev/c'); L(g, 'd', GH + 'd', true)
    const scope = { kind: 'group', groupId: g, descendants: false } as const
    const plan = planAutoGroup(c, scope, 'domain')
    expect(plan.buckets.map((b) => [b.name, b.existingId, b.linkIds.length])).toEqual([['github.com', null, 2]])
    expect(plan.stay).toBe(1)
    applyAutoGroup(c, scope, plan)
    const sub = findGroup(c, g)!.groups
    expect(sub.map((s) => s.name)).toEqual(['github.com'])
    expect(sub[0].links.map((l) => l.title)).toEqual(['a', 'b'])
    expect(titles(c, g)).toEqual(['c', 'd'])
  })

  it('reuses an existing same-named child case-insensitively', () => {
    const { c, g, L } = mk()
    const ex = addGroup(c, g, 'GitHub.com')
    L(g, 'a', GH + 'a'); L(g, 'b', GH + 'b')
    const scope = { kind: 'group', groupId: g, descendants: false } as const
    const plan = planAutoGroup(c, scope, 'domain')
    expect(plan.buckets[0].existingId).toBe(ex)
    applyAutoGroup(c, scope, plan)
    expect(findGroup(c, g)!.groups).toHaveLength(1)
    expect(titles(c, ex)).toEqual(['a', 'b'])
  })

  it('descendants flag controls subgroup links', () => {
    const { c, g, L } = mk()
    L(g, 'a', GH + 'a')
    L(addGroup(c, g, 'Sub'), 'b', GH + 'b')
    expect(planAutoGroup(c, { kind: 'group', groupId: g, descendants: true }, 'domain').buckets[0].linkIds).toHaveLength(2)
    expect(planAutoGroup(c, { kind: 'group', groupId: g, descendants: false }, 'domain').buckets).toEqual([])
  })

  it('global scope creates a top-level group', () => {
    const { c, L } = mk()
    L(addGroup(c, null, 'X'), 'a', GH + 'a')
    L(addGroup(c, null, 'Y'), 'b', GH + 'b')
    const plan = planAutoGroup(c, { kind: 'global' }, 'domain')
    applyAutoGroup(c, { kind: 'global' }, plan)
    const top = c.groups[c.groups.length - 1]
    expect(top.name).toBe('github.com')
    expect(top.links.map((l) => l.title)).toEqual(['a', 'b'])
  })

  it('by type with nothing detectable gives no buckets', () => {
    const { c, g, L } = mk()
    L(g, 'a', 'https://one.example/a'); L(g, 'b', 'https://two.example/b')
    expect(planAutoGroup(c, { kind: 'group', groupId: g, descendants: true }, 'type').buckets).toEqual([])
  })

  it('counts the reused group direct links toward minBucket in any scope', () => {
    const { c, g, L } = mk()
    const ex = addGroup(c, g, 'github.com')
    L(ex, 'x', GH + 'x')
    L(g, 'a', GH + 'a')
    const plan = planAutoGroup(c, { kind: 'group', groupId: g, descendants: false }, 'domain')
    expect(plan.buckets.map((b) => [b.existingId, b.linkIds.length])).toEqual([[ex, 1]])
  })

  it('leaves links nested inside the reused group alone', () => {
    const { c, g, L } = mk()
    const ex = addGroup(c, g, 'github.com')
    L(addGroup(c, ex, 'inner'), 'y', GH + 'y')
    L(g, 'a', GH + 'a'); L(g, 'b', GH + 'b')
    const plan = planAutoGroup(c, { kind: 'group', groupId: g, descendants: true }, 'domain')
    expect(plan.buckets[0].linkIds).toHaveLength(2)
    expect(plan.stay).toBe(1)
  })

  it('merges types whose names differ only by case and names reused groups as they are', () => {
    const { c, g, L } = mk()
    c.settings.types = [{ id: 't1', name: 'Docs' }, { id: 't2', name: 'docs' }]
    const l1 = L(g, 'a', 'https://a.example/'); const l2 = L(g, 'b', 'https://b.example/')
    for (const [id, t] of [[l1, 't1'], [l2, 't2']]) c.groups[0].links.find((l) => l.id === id)!.type = t
    const plan = planAutoGroup(c, { kind: 'group', groupId: g, descendants: false }, 'type')
    expect(plan.buckets).toHaveLength(1)
    const ex = addGroup(c, g, 'GitHub.com')
    L(g, 'c', GH + 'c'); L(g, 'd', GH + 'd')
    expect(planAutoGroup(c, { kind: 'group', groupId: g, descendants: false }, 'domain').buckets[0]).toMatchObject({ name: 'GitHub.com', existingId: ex })
  })

  it('one store.edit then undo restores the original', () => {
    const { c, g, L } = mk()
    L(g, 'a', GH + 'a'); L(g, 'b', GH + 'b')
    useLibrary.getState().load(c)
    const before = structuredClone(useLibrary.getState().collection)
    const scope = { kind: 'group', groupId: g, descendants: false } as const
    useLibrary.getState().edit((d) => applyAutoGroup(d, scope, planAutoGroup(d, scope, 'domain')))
    expect(findGroup(useLibrary.getState().collection, g)!.groups).toHaveLength(1)
    useLibrary.getState().undo()
    expect(useLibrary.getState().collection).toEqual(before)
  })
})
