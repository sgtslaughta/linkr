import type { Collection, Group, Id, Link } from '../../model/types'
import { collectLinks, findGroup } from '../../model/tree'

/** Links shown per column before "Show n more". */
export const SHOWN = 12

export interface Col {
  key: string
  name: string
  /** the group this heading selects and drops move into; none for Pinned */
  id?: Id
  links: Link[]
}

const collectAll = (gs: Group[]): Link[] => gs.flatMap((g) => collectLinks(g, true))

/** Columns for the view: Pinned + a column per top-level group, or In {group} + a column per subgroup. */
export function columnsOf(c: Collection, groupId: Id | null): Col[] {
  const g = groupId ? findGroup(c, groupId) : undefined
  const sub = (x: Group): Col => ({ key: x.id, id: x.id, name: x.name, links: collectLinks(x, true) })
  if (g) return [{ key: `in:${g.id}`, id: g.id, name: `In ${g.name}`, links: collectLinks(g, false) }, ...g.groups.map(sub)]
  const pinned = collectAll(c.groups).filter((l) => l.pinned)
  return [...(pinned.length ? [{ key: 'pinned', name: 'Pinned links', links: pinned }] : []), ...c.groups.map(sub)]
}

/** Every link the columns list, column by column, each once (a pinned link also shows in its group). */
export const idsOf = (cols: { links: Link[] }[]): Id[] => [...new Set(cols.flatMap((c) => c.links.map((l) => l.id)))]
