import type { Collection, Group, Id, Link } from '../../model/types'
import { findGroup } from '../../model/tree'
import { sortedLinks } from '../../model/sort'

export interface MillerColumn {
  /** the group this column lists the children of; null for the library root */
  parentId: Id | null
  groups: Group[]
  /** live links: only the last column lists them (its group's own) */
  links: Link[]
  /** the group chosen in this column, if any */
  selected: Id | null
}

/** Columns for a path of selected group ids from the root. A stale id ends the path there. */
export function millerColumns(c: Collection, path: Id[]): MillerColumn[] {
  const cols: MillerColumn[] = []
  let groups = c.groups
  let parentId: Id | null = null
  for (const id of path) {
    const g = findGroup(c, id)
    if (!g || !groups.some((x) => x.id === id)) break
    cols.push({ parentId, groups, links: [], selected: id })
    groups = g.groups
    parentId = id
  }
  const last = parentId ? findGroup(c, parentId) : undefined
  cols.push({ parentId, groups, links: last ? sortedLinks(last, false) : [], selected: null })
  return cols
}

/** Root-to-group ids for a group id; [] for none or unknown. */
export function pathTo(c: Collection, id: Id | null): Id[] {
  const walk = (gs: Group[], acc: Id[]): Id[] | undefined => {
    for (const g of gs) {
      if (g.id === id) return [...acc, g.id]
      const hit = walk(g.groups, [...acc, g.id])
      if (hit) return hit
    }
  }
  return id ? (walk(c.groups, []) ?? []) : []
}
