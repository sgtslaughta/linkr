import { linkType, typeName } from '../model/linkType'
import type { Link, Settings } from '../model/types'
import { hostOf } from '../model/url'

/** How the main list arranges links. Session-only: never saved. */
export type Lens = 'tree' | 'domain' | 'tag' | 'type' | 'flat'
export type BucketBy = Extract<Lens, 'domain' | 'tag' | 'type'>

export const LENSES: { id: Lens; label: string }[] = [
  { id: 'tree', label: 'Groups' },
  { id: 'domain', label: 'Domain' },
  { id: 'tag', label: 'Tag' },
  { id: 'type', label: 'Type' },
  { id: 'flat', label: 'Flat' },
]

export const isBucketLens = (l: Lens): l is BucketBy => l === 'domain' || l === 'tag' || l === 'type'

export interface Bucket {
  key: string
  label: string
  links: Link[]
}

const NONE: Record<BucketBy, string> = { domain: 'No domain', tag: 'No tag', type: 'Other' }

/** Keys for one link: its host (www. stripped), its tags, or its type; [''] when it has none. */
function keyer(by: BucketBy, settings: Settings): (l: Link) => string[] {
  if (by === 'domain') return (l) => [hostOf(l.url)]
  if (by === 'tag') return (l) => (l.tags?.length ? [...new Set(l.tags)] : [''])
  const byHost = new Map<string, string>() // detection per host, not per link: 10k links stay fast
  return (l) => {
    if (l.type) return [l.type]
    const h = hostOf(l.url)
    let t = byHost.get(h)
    if (t === undefined) byHost.set(h, (t = linkType(l, settings)))
    return [t]
  }
}

/** Links bucketed by domain, tag or type, sorted by label; the '' bucket (none) last. A link with two tags is in both. */
export function bucketLinks(links: Link[], by: BucketBy, settings: Settings): Bucket[] {
  const keys = keyer(by, settings)
  const map = new Map<string, Link[]>()
  for (const l of links) {
    for (const k of keys(l)) {
      const list = map.get(k)
      if (list) list.push(l)
      else map.set(k, [l])
    }
  }
  const label = (k: string) => (!k ? NONE[by] : by === 'type' ? typeName(k, settings) : k)
  const out = [...map].map(([key, ls]) => ({ key, label: label(key), links: ls }))
  return out.sort((a, b) => (!a.key ? 1 : !b.key ? -1 : a.label.localeCompare(b.label)))
}

/** The bucket showing the active copy of a link: `prefer` while it still holds the link, else the first copy; -1 when none. */
export function activeBucket(buckets: Bucket[], id: string | null, prefer: number | null): number {
  if (!id) return -1
  const has = (i: number) => !!buckets[i]?.links.some((l) => l.id === id)
  return prefer !== null && has(prefer) ? prefer : buckets.findIndex((_, i) => has(i))
}
