import type { Link, Settings } from '../../model/types'
import { hostOf } from '../../model/url'
import { typeLabel } from './LinkTiles'

export type ColKey = 'short' | 'title' | 'domain' | 'type' | 'tags' | 'added' | 'updated'
export interface Sort {
  key: ColKey
  dir: 'asc' | 'desc'
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** The sort text of one cell; type detection is cached per host so 10k links stay fast. */
function keyFn(key: ColKey, settings: Settings): (l: Link) => string {
  if (key === 'title') return (l) => l.title
  if (key === 'short') return (l) => l.short ?? ''
  if (key === 'domain') return (l) => hostOf(l.url)
  if (key === 'tags') return (l) => l.tags?.[0] ?? ''
  if (key === 'added' || key === 'updated') return (l) => l[key]
  const byHost = new Map<string, string>()
  return (l) => {
    if (l.type) return typeLabel(l, settings)
    const h = hostOf(l.url)
    let t = byHost.get(h)
    if (t === undefined) byHost.set(h, (t = typeLabel(l, settings)))
    return t
  }
}

/**
 * Links in table order: by `rank` first (a lens bucket), then the column sort; ties keep the input
 * order (stable). No sort and no rank returns the input as is.
 */
export function sortRows(links: Link[], sort: Sort | null, settings: Settings, rank?: (l: Link) => number): Link[] {
  if (!sort && !rank) return links
  const key = sort ? keyFn(sort.key, settings) : null
  const sign = sort?.dir === 'desc' ? -1 : 1
  const rows = links.map((l, i) => ({ l, i, r: rank ? rank(l) : 0, k: key ? key(l) : '' }))
  rows.sort((a, b) => a.r - b.r || (key ? sign * collator.compare(a.k, b.k) : 0) || a.i - b.i)
  return rows.map((x) => x.l)
}
