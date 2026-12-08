import type { Group, Link, SortKey } from './types'
import { collectLinks } from './tree'
import { hostOf } from './url'

export const SORT_KEYS: readonly SortKey[] = ['manual', 'title', 'added', 'updated', 'domain']
export const SORT_LABELS: Record<SortKey, string> = { manual: 'Manual', title: 'Title', added: 'Date added', updated: 'Date updated', domain: 'Domain' }

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const byTitle = (a: Link, b: Link) => collator.compare(a.title, b.title)
/** Newest first by time; a value that isn't a date falls back to comparing the text. */
const newest = (k: 'added' | 'updated') => (a: Link, b: Link) => {
  const x = Date.parse(a[k])
  const y = Date.parse(b[k])
  if (Number.isNaN(x) || Number.isNaN(y)) return a[k] < b[k] ? 1 : a[k] > b[k] ? -1 : 0
  return y - x
}

/**
 * A group's links in its `sort` order. manual (or unset) is the file order, returned as is; the rest
 * return a sorted copy (stable: ties keep file order). Title is numeric-aware, added/updated newest first,
 * domain is host then title.
 */
export function sortLinks(links: Link[], sort: SortKey | undefined): Link[] {
  if (!sort || sort === 'manual') return links
  if (sort === 'domain') {
    const host = new Map(links.map((l) => [l.id, hostOf(l.url)]))
    return [...links].sort((a, b) => collator.compare(host.get(a.id)!, host.get(b.id)!) || byTitle(a, b))
  }
  return [...links].sort(sort === 'title' ? byTitle : newest(sort))
}

/** collectLinks in the group's own sort order (`recursive`: subgroups' links too, sorted together). */
export const sortedLinks = (g: Group, recursive: boolean): Link[] => sortLinks(collectLinks(g, recursive), g.sort)

/** Every live link under `g` as the tree shows it: each group's own links in its sort, then its subgroups'. */
export const sortedDeep = (g: Group): Link[] => [...sortedLinks(g, false), ...g.groups.flatMap(sortedDeep)]
