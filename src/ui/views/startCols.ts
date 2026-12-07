import { create } from 'zustand'
import type { Collection, Group, Id, Link } from '../../model/types'
import { collectLinks, findGroup } from '../../model/tree'
import { sortedDeep, sortedLinks } from '../../model/sort'
import { isSectionOpen, type SectionState } from './startSections'

/** Links shown per column before "Show n more". */
export const SHOWN = 12

export interface Col {
  key: string
  name: string
  /** the group this heading selects and drops move into; none for Pinned */
  id?: Id
  /** the column's own list: its group's own links (or the pinned links) */
  links: Link[]
  /** subgroups, shown as folding sections under the list (none in Pinned and In {group}) */
  groups: Group[]
  /** every link the column holds, sections included: the count, Open all */
  all: Link[]
  /** the group orders its links itself (not manual): no reorder drops */
  sorted?: boolean
}

const isSorted = (g: Group) => (g.sort ?? 'manual') !== 'manual'
const collectAll = (gs: Group[]): Link[] => gs.flatMap((g) => collectLinks(g, true))

/** Columns for the view: Pinned + a column per top-level group, or In {group} + a column per subgroup. */
export function columnsOf(c: Collection, groupId: Id | null): Col[] {
  const g = groupId ? findGroup(c, groupId) : undefined
  const flat = (key: string, name: string, links: Link[], id?: Id, sorted?: boolean): Col => ({ key, name, id, links, groups: [], all: links, sorted })
  const sub = (x: Group): Col => ({ key: x.id, id: x.id, name: x.name, links: sortedLinks(x, false), sorted: isSorted(x), groups: x.groups, all: sortedDeep(x) })
  if (g) return [flat(`in:${g.id}`, `In ${g.name}`, sortedLinks(g, false), g.id, isSorted(g)), ...g.groups.map(sub)]
  const pinned = collectAll(c.groups).filter((l) => l.pinned)
  return [...(pinned.length ? [flat('pinned', 'Pinned links', pinned)] : []), ...c.groups.map(sub)]
}

/** Every link the columns hold, column by column, each once (a pinned link also shows in its group). */
export const idsOf = (cols: Col[]): Id[] => [...new Set(cols.flatMap((c) => c.all.map((l) => l.id)))]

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

/** A column's links on screen: its own (up to SHOWN unless opened), then each open section's, depth first. */
export function columnLinks(c: Col, more: ReadonlySet<string>, selectedId: Id | null, open: SectionState): Link[] {
  const walk = (gs: Group[], depth: number): Link[] =>
    gs.flatMap((g) => (isSectionOpen(open, g, depth) ? [...sortedLinks(g, false), ...walk(g.groups, depth + 1)] : []))
  return [...(isOpen(c, more, selectedId) ? c.links : c.links.slice(0, SHOWN)), ...walk(c.groups, 1)]
}

/**
 * The links on screen, column by column, each once: what j/k walk and Shift ranges, Ctrl+A and block drops
 * order by. Links behind "Show n more", in shut sections and in shut columns are left out.
 */
export function visibleStartLinks(cols: Col[], fold: { more: ReadonlySet<string>; shut: ReadonlySet<string> }, selectedId: Id | null, open: SectionState): Link[] {
  const seen = new Set<Id>()
  return cols
    .filter((c) => !fold.shut.has(c.key))
    .flatMap((c) => columnLinks(c, fold.more, selectedId, open))
    .filter((l) => !seen.has(l.id) && !!seen.add(l.id))
}
