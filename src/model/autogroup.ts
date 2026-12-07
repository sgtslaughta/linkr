import { linkType, typeName } from './linkType'
import { addGroup, findGroup } from './tree'
import type { Collection, Group, Id, Link } from './types'
import { hostOf } from './url'

export type AutoGroupScope = { kind: 'global' } | { kind: 'group'; groupId: Id; descendants: boolean }
export interface AutoGroupBucket {
  name: string
  /** An existing child of the target parent with this name (case-insensitive), reused instead of created. */
  existingId: Id | null
  linkIds: Id[]
}
export interface AutoGroupPlan {
  by: 'domain' | 'type'
  buckets: AutoGroupBucket[]
  /** Live links in scope that no bucket moves. */
  stay: number
}

/** The groups the buckets become children of: the scope's group's children, or the top level. */
const siblingsOf = (c: Collection, scope: AutoGroupScope): Group[] =>
  scope.kind === 'global' ? c.groups : (findGroup(c, scope.groupId)?.groups ?? [])

/** Live links in scope, in display order (a group's own links, then its subgroups'), with their source group. */
function inScope(c: Collection, scope: AutoGroupScope): { link: Link; from: Group }[] {
  const out: { link: Link; from: Group }[] = []
  const walk = (g: Group, deep: boolean) => {
    for (const link of g.links) if (!link.archived) out.push({ link, from: g })
    if (deep) g.groups.forEach((s) => walk(s, true))
  }
  if (scope.kind === 'global') c.groups.forEach((g) => walk(g, true))
  else {
    const g = findGroup(c, scope.groupId)
    if (g) walk(g, scope.descendants)
  }
  return out
}

/** Sort links into buckets by domain or type; buckets under `minBucket` links (counting those already in a reused group) stay. */
export function planAutoGroup(c: Collection, scope: AutoGroupScope, by: 'domain' | 'type', minBucket = 2): AutoGroupPlan {
  const siblings = siblingsOf(c, scope)
  const items = inScope(c, scope)
  const keyOf = (l: Link) => (by === 'domain' ? hostOf(l.url) : linkType(l, c.settings))
  const nameOf = (k: string) => (by === 'domain' ? k : typeName(k, c.settings))
  const groups = new Map<string, { name: string; existing: Group | null; ids: Id[]; there: number }>()
  for (const { link, from } of items) {
    const key = keyOf(link)
    if (!key) continue
    let b = groups.get(key)
    if (!b) {
      const name = nameOf(key)
      b = { name, existing: siblings.find((g) => g.name.toLowerCase() === name.toLowerCase()) ?? null, ids: [], there: 0 }
      groups.set(key, b)
    }
    if (b.existing && from.id === b.existing.id) b.there++
    else b.ids.push(link.id)
  }
  const buckets = [...groups.values()]
    .filter((b) => b.ids.length > 0 && b.ids.length + b.there >= minBucket)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((b) => ({ name: b.name, existingId: b.existing?.id ?? null, linkIds: b.ids }))
  const moved = buckets.reduce((n, b) => n + b.linkIds.length, 0)
  return { by, buckets, stay: items.length - moved }
}

/** Create or reuse each bucket's group under the scope's parent and move its links in. Call inside one store.edit. */
export function applyAutoGroup(draft: Collection, scope: AutoGroupScope, plan: AutoGroupPlan): void {
  const parentId = scope.kind === 'global' ? null : scope.groupId
  if (parentId && !findGroup(draft, parentId)) return
  const pos = new Map(inScope(draft, scope).map((x, i) => [x.link.id, { ...x, i }]))
  for (const b of plan.buckets) {
    const movers = b.linkIds.flatMap((id) => pos.get(id) ?? []).sort((x, y) => x.i - y.i)
    if (!movers.length) continue
    const target = findGroup(draft, b.existingId ?? addGroup(draft, parentId, b.name))
    if (!target) continue
    const ids = new Set(movers.map((m) => m.link.id))
    for (const from of new Set(movers.map((m) => m.from))) from.links = from.links.filter((l) => !ids.has(l.id))
    target.links.push(...movers.map((m) => m.link))
  }
}
