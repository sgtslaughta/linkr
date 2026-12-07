import { create } from 'zustand'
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

/** Start's folds (column keys): opened past SHOWN ("Show n more"), and shut (the phone layout's collapse). */
export const useStartFold = create<{ more: ReadonlySet<string>; shut: ReadonlySet<string> }>(() => ({ more: new Set(), shut: new Set() }))

/** Flip `key` in one of the folds. */
export function flipFold(which: 'more' | 'shut', key: string) {
  const n = new Set(useStartFold.getState()[which])
  if (!n.delete(key)) n.add(key)
  useStartFold.setState({ [which]: n })
}

/** A column shows all its links when opened, or when the chosen link is past the first SHOWN. */
export const isOpen = (c: Col, more: ReadonlySet<string>, selectedId: Id | null) =>
  more.has(c.key) || c.links.findIndex((l) => l.id === selectedId) >= SHOWN

/**
 * The links on screen, column by column, each once: what j/k walk and Shift ranges, Ctrl+A and block drops
 * order by. Links behind "Show n more" and in shut columns are left out.
 */
export function visibleStartLinks(cols: Col[], fold: { more: ReadonlySet<string>; shut: ReadonlySet<string> }, selectedId: Id | null): Link[] {
  const seen = new Set<Id>()
  return cols
    .filter((c) => !fold.shut.has(c.key))
    .flatMap((c) => (isOpen(c, fold.more, selectedId) ? c.links : c.links.slice(0, SHOWN)))
    .filter((l) => !seen.has(l.id) && !!seen.add(l.id))
}
