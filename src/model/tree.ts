import { newId } from './ids'
import type { Collection, Group, Id, Link } from './types'

const now = () => new Date().toISOString()

/** Locate the sibling array containing a group, plus its parent (null = top level). */
type Loc = { list: Group[]; parent: Group | null; index: number }

function locateGroup(
  c: Collection,
  id: Id,
): Loc | undefined {
  const walk = (list: Group[], parent: Group | null): Loc | undefined => {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) return { list, parent, index: i }
      const hit = walk(list[i].groups, list[i])
      if (hit) return hit
    }
    return undefined
  }
  return walk(c.groups, null)
}

export function findGroup(c: Collection, id: Id): Group | undefined {
  const loc = locateGroup(c, id)
  return loc?.list[loc.index]
}

export function findLink(c: Collection, id: Id): { link: Link; group: Group } | undefined {
  const walk = (list: Group[]): { link: Link; group: Group } | undefined => {
    for (const group of list) {
      const link = group.links.find((l) => l.id === id)
      if (link) return { link, group }
      const hit = walk(group.groups)
      if (hit) return hit
    }
    return undefined
  }
  return walk(c.groups)
}

export function parentOf(c: Collection, groupId: Id): Group | null {
  return locateGroup(c, groupId)?.parent ?? null
}

function mustGroup(c: Collection, id: Id): Group {
  const g = findGroup(c, id)
  if (!g) throw new Error(`Group not found: ${id}`)
  return g
}

function mustLink(c: Collection, id: Id) {
  const f = findLink(c, id)
  if (!f) throw new Error(`Link not found: ${id}`)
  return f
}

export function addLink(
  c: Collection,
  groupId: Id,
  link: Omit<Link, 'id' | 'added' | 'updated'>,
): Id {
  const id = newId('link')
  const t = now()
  mustGroup(c, groupId).links.push({ ...link, id, added: t, updated: t } as Link)
  return id
}

export function updateLink(c: Collection, id: Id, patch: Partial<Link>): void {
  const { link } = mustLink(c, id)
  Object.assign(link, patch, { updated: now() })
}

export function addGroup(c: Collection, parentId: Id | null, name: string): Id {
  const id = newId('group')
  const t = now()
  const g: Group = { id, name, added: t, updated: t, links: [], groups: [] }
  ;(parentId === null ? c.groups : mustGroup(c, parentId).groups).push(g)
  return id
}

export function updateGroup(c: Collection, id: Id, patch: Partial<Group>): void {
  Object.assign(mustGroup(c, id), patch, { updated: now() })
}

export function moveLink(c: Collection, id: Id, toGroupId: Id, index: number): void {
  const { link, group } = mustLink(c, id)
  const dest = mustGroup(c, toGroupId)
  group.links.splice(group.links.indexOf(link), 1)
  dest.links.splice(index, 0, link)
}

export function moveGroup(c: Collection, id: Id, toParentId: Id | null, index: number): void {
  const loc = locateGroup(c, id)
  if (!loc) throw new Error(`Group not found: ${id}`)
  const g = loc.list[loc.index]
  if (toParentId !== null && (toParentId === id || findGroup({ ...c, groups: [g] }, toParentId))) {
    throw new Error('Cannot move a group into itself')
  }
  const dest = toParentId === null ? c.groups : mustGroup(c, toParentId).groups
  loc.list.splice(loc.index, 1)
  dest.splice(index, 0, g)
}

export function removeItem(c: Collection, id: Id): void {
  const loc = locateGroup(c, id)
  if (loc) {
    loc.list.splice(loc.index, 1)
    return
  }
  const f = findLink(c, id)
  if (f) f.group.links.splice(f.group.links.indexOf(f.link), 1)
}

export function collectLinks(g: Group, recursive: boolean): Link[] {
  const out = g.links.filter((l) => !l.archived)
  if (recursive) for (const sub of g.groups) out.push(...collectLinks(sub, true))
  return out
}

/** Group id -> "Parent / Child", depth-first in tree order. */
export function groupPaths(groups: Group[], prefix = '', out = new Map<Id, string>()): Map<Id, string> {
  for (const g of groups) {
    const p = prefix ? `${prefix} / ${g.name}` : g.name
    out.set(g.id, p)
    groupPaths(g.groups, p, out)
  }
  return out
}
