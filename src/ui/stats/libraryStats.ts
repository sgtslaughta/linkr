import { findDuplicates } from '../../model/dedup'
import { effectiveType } from '../../model/detect'
import { isGroup } from '../../model/trash'
import type { Collection, Group, Id, Link } from '../../model/types'
import { hostOf } from '../../model/url'

export const MONTHS = 12
const TOP = 5

export interface Ranked { key: string; count: number }
export interface LibraryStats {
  /** Live links that are not archived. Every breakdown below counts these. */
  links: number
  groups: number
  tags: number
  pinned: number
  archived: number
  /** Links in Trash, including those inside trashed groups. */
  trashed: number
  /** Added per month, oldest first; the last bin is the current month. */
  months: number[]
  /** First of each month in `months`, local time. */
  monthStarts: Date[]
  /** Added in the 12 months before the window; null when the library has nothing that old. */
  prior: number | null
  topTags: Ranked[]
  /** `link`: one link on that host, for its icon. */
  topDomains: (Ranked & { link: Link })[]
  /** Type id ('' = untyped), largest first. */
  types: Ranked[]
  last: { link: Link; groupId: Id } | null
  duplicates: number
  untagged: number
  emptyGroups: number
}

/** Local month index since year 0, so months compare and subtract across years. */
const monthOf = (d: Date) => d.getFullYear() * 12 + d.getMonth()

/** Count desc, then key asc: ties are stable whatever the walk order. */
const rank = (m: Map<string, number>, n = Infinity): Ranked[] =>
  [...m].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)).slice(0, n)

const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1)

function trashedLinks(item: Link | Group): number {
  if (!isGroup(item)) return 1
  return item.links.length + item.groups.reduce((n, g) => n + trashedLinks(g), 0)
}

/** Whole-library stats (never the current group). Pure; `now` fixes the month window. */
export function libraryStats(c: Collection, now: Date = new Date()): LibraryStats {
  const end = monthOf(now)
  const first = end - MONTHS + 1
  const months = new Array<number>(MONTHS).fill(0)
  let prior = 0
  let older = false
  const tags = new Map<string, number>()
  const hosts = new Map<string, number>()
  const hostLink = new Map<string, Link>()
  const types = new Map<string, number>()
  let links = 0, groups = 0, pinned = 0, archived = 0, untagged = 0, emptyGroups = 0
  let last: LibraryStats['last'] = null

  const walk = (gs: Group[]) => {
    for (const g of gs) {
      groups++
      if (!g.links.length && !g.groups.length) emptyGroups++
      for (const l of g.links) {
        if (l.archived) { archived++; continue }
        links++
        if (l.pinned) pinned++
        const m = monthOf(new Date(l.added))
        if (m >= first && m <= end) months[m - first]++
        else if (m >= first - MONTHS && m < first) prior++
        if (m < first) older = true
        if (l.tags?.length) for (const t of l.tags) bump(tags, t)
        else untagged++
        const h = hostOf(l.url)
        if (h) {
          bump(hosts, h)
          if (!hostLink.has(h)) hostLink.set(h, l)
        }
        bump(types, effectiveType(l, c.settings) ?? '')
        if (!last || l.added > last.link.added) last = { link: l, groupId: g.id }
      }
      walk(g.groups)
    }
  }
  walk(c.groups)

  return {
    links, groups, tags: tags.size, pinned, archived,
    trashed: c.trash.reduce((n, e) => n + trashedLinks(e.item), 0),
    months,
    monthStarts: months.map((_, i) => new Date(Math.floor((first + i) / 12), (first + i) % 12, 1)),
    prior: older ? prior : null,
    topTags: rank(tags, TOP),
    topDomains: rank(hosts, TOP).map((r) => ({ ...r, link: hostLink.get(r.key)! })),
    types: rank(types),
    last,
    duplicates: findDuplicates(c).length,
    untagged,
    emptyGroups,
  }
}

export interface Delta { dir: 'up' | 'down' | 'flat'; now: number; prev: number; pct: number | null }
/** Added this month vs last month; `pct` is null when last month had none (no base to grow from). */
export function monthDelta(months: number[]): Delta {
  const now = months.at(-1) ?? 0
  const prev = months.at(-2) ?? 0
  const dir = now > prev ? 'up' : now < prev ? 'down' : 'flat'
  return { dir, now, prev, pct: prev ? ((now - prev) / prev) * 100 : now ? null : 0 }
}

/** Library size at the end of each month in `months`, ending at `links`. */
export function cumulative(links: number, months: number[]): number[] {
  let n = links - months.reduce((a, b) => a + b, 0)
  return months.map((m) => Math.max(0, (n += m)))
}

const cache = new WeakMap<Collection, LibraryStats>()
/** Memoized on the collection's identity (immer gives a new one on every edit). */
export function cachedStats(c: Collection): LibraryStats {
  let s = cache.get(c)
  if (!s) cache.set(c, (s = libraryStats(c)))
  return s
}
