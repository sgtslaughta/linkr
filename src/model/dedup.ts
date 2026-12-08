import type { Collection, Group, Id, Link } from './types'

const TRACKING = /^(utm_|fbclid$|gclid$)/i

export function normalizeUrl(url: string): string {
  const raw = url.trim()
  try {
    const u = new URL(raw)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return raw
    const params = new URLSearchParams()
    u.searchParams.forEach((v, k) => {
      if (!TRACKING.test(k)) params.append(k, v)
    })
    const qs = params.toString()
    const path = u.pathname.replace(/\/$/, '')
    const host = u.host.toLowerCase().replace(/^www\./, '')
    return `${u.protocol}//${host}${path}${qs ? `?${qs}` : ''}${u.hash}`
  } catch {
    return raw
  }
}

export interface DupCluster {
  key: string
  items: { link: Link; groupId: Id }[]
}

/** Live tree only (archived included, trash never). Display order: links then subgroups. */
export function findDuplicates(c: Collection): DupCluster[] {
  const map = new Map<string, DupCluster>()
  const walk = (gs: Group[]) => {
    for (const g of gs) {
      for (const link of g.links) {
        const key = normalizeUrl(link.url)
        const cl = map.get(key) ?? { key, items: [] }
        cl.items.push({ link, groupId: g.id })
        map.set(key, cl)
      }
      walk(g.groups)
    }
  }
  walk(c.groups)
  return [...map.values()].filter((cl) => cl.items.length >= 2)
}

export function mergeLinkInto(
  target: Link,
  src: Partial<Link>,
  shortFree: (s: string) => boolean,
): void {
  target.tags = [...new Set([...(target.tags ?? []), ...(src.tags ?? [])])]
  for (const k of ['desc', 'notes', 'type', 'icon', 'preview'] as const) {
    if (!target[k] && src[k]) (target as Record<string, unknown>)[k] = src[k]
  }
  if (!target.short && src.short && shortFree(src.short)) target.short = src.short
  target.pinned = !!(target.pinned || src.pinned)
  if (src.added && (!target.added || src.added < target.added)) target.added = src.added
  target.updated = new Date().toISOString()
}
