import { findGroup, findLink, parentOf } from '../model/tree'
import type { Collection, Group, Id } from '../model/types'
import { plural } from '../text/plural'

/** One row of the Move to tree. `id: null` is the Top level root; `anc` lists ancestor ids, root first. */
export type MoveNode = { id: Id | null; name: string; depth: number; kids: boolean; anc: (Id | null)[]; reason?: string }

/**
 * Every destination for `itemId` in tree order, each invalid one with the reason it can't be chosen.
 * `linkIds` (two or more links, a bulk move): any group takes them, but the one they all share already.
 */
export function moveTree(c: Collection, itemId: Id, linkIds?: Id[]) {
  const bulk = !!linkIds && linkIds.length > 1
  const group = bulk ? undefined : findGroup(c, itemId)
  const name = bulk ? plural(linkIds.length, 'link') : (group?.name ?? findLink(c, itemId)?.link.title ?? '')
  const homes = bulk ? new Set(linkIds.map((id) => findLink(c, id)?.group.id)) : null
  const here = homes ? (homes.size === 1 ? [...homes][0] : undefined) : group ? (parentOf(c, itemId)?.id ?? null) : findLink(c, itemId)?.group.id
  const why = (id: Id | null, anc: (Id | null)[]) =>
    id === here ? (id === null ? 'Already at the top level' : 'Already in this group')
    : id === null ? (group ? undefined : 'Links must be in a group')
    : id === itemId ? "Can't move a group into itself"
    : group && anc.includes(itemId) ? "Can't move a group into its own subgroup"
    : undefined
  const nodes: MoveNode[] = [{ id: null, name: 'Top level', depth: 0, kids: c.groups.length > 0, anc: [], reason: why(null, []) }]
  const walk = (gs: Group[], anc: (Id | null)[]) => {
    for (const g of gs) {
      nodes.push({ id: g.id, name: g.name, depth: anc.length, kids: g.groups.length > 0, anc, reason: why(g.id, anc) })
      walk(g.groups, [...anc, g.id])
    }
  }
  walk(c.groups, [null])
  return { name, here, nodes }
}

/** Rows on screen: under expanded branches only, or with a query, the matches plus their ancestors. */
export function visible(nodes: MoveNode[], open: Set<Id | null>, query: string): MoveNode[] {
  const q = query.trim().toLowerCase()
  if (q) {
    const keep = new Set<Id | null>()
    for (const n of nodes) if (n.name.toLowerCase().includes(q)) [...n.anc, n.id].forEach((id) => keep.add(id))
    return nodes.filter((n) => keep.has(n.id))
  }
  return nodes.filter((n) => n.anc.every((a) => open.has(a)))
}
