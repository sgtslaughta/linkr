import { ROOT, type Collection, type Group, type Id, type Link, type TrashEntry } from './types'

export type Kind = 'link' | 'group'
export type Fields = Record<string, unknown>
export interface Node { kind: Kind; parent: Id; fields: Fields }
export interface Flat { nodes: Map<Id, Node>; order: Map<string, Id[]> }

/** Order-array key: a parent holds separate link and group lists. */
export const slot = (parent: Id, kind: Kind) => `${parent}/${kind}`

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a).filter((k) => (a as Fields)[k] !== undefined)
  const kb = Object.keys(b).filter((k) => (b as Fields)[k] !== undefined)
  return ka.length === kb.length && ka.every((k) => deepEqual((a as Fields)[k], (b as Fields)[k]))
}

/** Shallow copy of `obj` (deep-cloned values) without `keys`. */
export function omit(obj: object, keys: string[]): Fields {
  return structuredClone(Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k))))
}

const fieldsOf = (item: Link | Group): Fields => omit(item, ['links', 'groups'])

export function flatten(c: Collection): Flat {
  const nodes = new Map<Id, Node>()
  const order = new Map<string, Id[]>()
  const walk = (groups: Group[], parent: Id) => {
    order.set(slot(parent, 'group'), groups.map((g) => g.id))
    for (const g of groups) {
      nodes.set(g.id, { kind: 'group', parent, fields: fieldsOf(g) })
      order.set(slot(g.id, 'link'), g.links.map((l) => l.id))
      for (const l of g.links) nodes.set(l.id, { kind: 'link', parent: g.id, fields: fieldsOf(l) })
      walk(g.groups, g.id)
    }
  }
  walk(c.groups, ROOT)
  return { nodes, order }
}

/** Every id inside the trash, including children of trashed groups. */
export function trashIds(c: Collection): Set<Id> {
  const out = new Set<Id>()
  const visit = (item: Link | Group) => {
    out.add(item.id)
    if ('links' in item && Array.isArray(item.links)) item.links.forEach(visit)
    if ('groups' in item && Array.isArray(item.groups)) item.groups.forEach(visit)
  }
  c.trash.forEach((e) => visit(e.item))
  return out
}

/** Rebuild nested groups from merged nodes and per-slot order. */
export function unflatten(nodes: Map<Id, Node>, order: Map<string, Id[]>): Group[] {
  const build = (parent: Id): Group[] =>
    (order.get(slot(parent, 'group')) ?? []).map((id) => ({
      ...nodes.get(id)!.fields,
      links: (order.get(slot(id, 'link')) ?? []).map((lid) => nodes.get(lid)!.fields as Link),
      groups: build(id),
    }) as Group)
  return build(ROOT)
}

export interface Hit { arr: (Link | Group)[]; i: number; parent: Id }

/** Locate an item in a nested tree: its containing array, index and parent id. */
export function locate(groups: Group[], id: Id, parent: Id = ROOT): Hit | undefined {
  const gi = groups.findIndex((g) => g.id === id)
  if (gi >= 0) return { arr: groups, i: gi, parent }
  for (const g of groups) {
    const i = g.links.findIndex((l) => l.id === id)
    if (i >= 0) return { arr: g.links, i, parent: g.id }
    const hit = locate(g.groups, id, g.id)
    if (hit) return hit
  }
}

const kids = (x: Link | Group): (Link | Group)[] =>
  Array.isArray(x.links) && Array.isArray(x.groups) ? [...x.links, ...x.groups] : []

/**
 * Make trash disjoint from the live tree and free of duplicate ids, losing nothing:
 * live (or already-trashed) ids are stripped from entries; their non-live descendants
 * are salvaged as their own entries. Earlier entries win.
 */
export function pruneTrash(entries: TrashEntry[], live: Set<Id>): TrashEntry[] {
  const taken = new Set(live)
  const out: TrashEntry[] = []
  for (const e of entries) {
    const strip = (x: Link | Group): Link | Group => {
      if (!Array.isArray(x.links) || !Array.isArray(x.groups)) return x // a link: leaf
      const keep = (c: Link | Group) => {
        if (taken.has(c.id)) return visit(c, x.id), false
        return taken.add(c.id), true
      }
      const g = x as Group
      return { ...g, links: g.links.filter(keep), groups: g.groups.filter(keep).map(strip) as Group[] }
    }
    const visit = (x: Link | Group, from: Id): void => {
      if (taken.has(x.id)) return kids(x).forEach((c) => visit(c, x.id))
      taken.add(x.id)
      const item = strip(x)
      out.push({ ...e, item: structuredClone(item), from })
    }
    visit(e.item, e.from)
  }
  return out
}
