import { isGroup } from '../model/trash'
import { plural } from '../text/plural'
import { findGroup } from '../model/tree'
import { ROOT, type Collection, type Group, type Id, type Link, type TrashEntry } from '../model/types'

export const nameOf = (x: Link | Group) => (isGroup(x) ? x.name : x.title)

/** Every link in an item: itself, or everything under a group (archived included). */
export const linksIn = (x: Link | Group): Link[] => (isGroup(x) ? [...x.links, ...x.groups.flatMap(linksIn)] : [x])
export const linkCount = (g: Group) => linksIn(g).length
export const trashLinkCount = (t: TrashEntry[]) => t.reduce((n, e) => n + linksIn(e.item).length, 0)

/** The Trash table's Removed column: "in 30 days", "in 1 day", "today". */
export const removedIn = (days: number) => (days <= 0 ? 'today' : `in ${plural(days, 'day')}`)

/** "2 items" or, when groups hold more, "2 items (14 links)". */
export function allItems(t: TrashEntry[]) {
  const m = trashLinkCount(t)
  return m === t.length ? plural(t.length, 'item') : `${plural(t.length, 'item')} (${plural(m, 'link')})`
}

/** "Dev / Rust" for a live group id; null when the group is gone. */
export function groupPath(groups: Group[], id: Id): string | null {
  for (const g of groups) {
    if (g.id === id) return g.name
    const sub = groupPath(g.groups, id)
    if (sub) return `${g.name} / ${sub}`
  }
  return null
}

/** Where a trash entry came from: a group path, "Top level", or "Deleted group". */
export const fromLabel = (c: Collection, from: Id) => (from === ROOT ? 'Top level' : (groupPath(c.groups, from) ?? 'Deleted group'))

/** A parent's display name for "Restore to …" and the restore toast. */
export const parentName = (c: Collection, id: Id | null) => (id && id !== ROOT ? findGroup(c, id)?.name : undefined) ?? 'Top level'
