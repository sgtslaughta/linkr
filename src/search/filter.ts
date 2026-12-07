import { effectiveType } from '../model/detect'
import { hostOf } from '../model/url'
import type { Collection, Group, Id, Link, Settings } from '../model/types'
import type { DateFilter, Query } from './query'

export interface LinkCtx {
  link: Link
  groupId: Id
  /** Ancestors root → own group. */
  path: Group[]
}

/** Display order (own links, then subgroups). Includes archived, never trash. */
export function flattenLinks(c: Collection): LinkCtx[] {
  const out: LinkCtx[] = []
  const walk = (groups: Group[], parents: Group[]) => {
    for (const g of groups) {
      const path = [...parents, g]
      for (const link of g.links) out.push({ link, groupId: g.id, path })
      walk(g.groups, path)
    }
  }
  walk(c.groups, [])
  return out
}

const DAY = 86_400_000

// effectiveType rebuilds the type table per call; memoize per settings + link.
const typeMemo = new WeakMap<Settings, WeakMap<Link, string>>()
function typeOf(link: Link, s: Settings): string {
  let m = typeMemo.get(s)
  if (!m) typeMemo.set(s, (m = new WeakMap()))
  let t = m.get(link)
  if (t === undefined) m.set(link, (t = (effectiveType(link, s) ?? '').toLowerCase()))
  return t
}

function dateOk(link: Link, f: DateFilter): boolean {
  const t = Date.parse(link[f.field])
  if (isNaN(t)) return false
  const d = f.date.getTime()
  if (f.cmp === '>') return t > d
  if (f.cmp === '<') return t < d
  return Math.floor(t / DAY) === Math.floor(d / DAY)
}

export function matchesFilters(x: LinkCtx, q: Query, s: Settings): boolean {
  const { link } = x
  const archived = q.is.includes('archived')
  if (archived !== !!link.archived) return false
  if (q.is.includes('pinned') && link.pinned !== true) return false
  for (const v of q.tags) {
    const lv = v.toLowerCase()
    const hit = (link.tags ?? []).some((t) => {
      const lt = t.toLowerCase()
      return lt === lv || lt.startsWith(lv + '/')
    })
    if (!hit) return false
  }
  if (q.types.length) {
    const t = typeOf(link, s)
    if (!q.types.every((v) => t === v.toLowerCase())) return false
  }
  if (q.domains.length) {
    const h = hostOf(link.url)
    if (!q.domains.every((d) => h === d || h.endsWith('.' + d))) return false
  }
  for (const v of q.inGroups) {
    const lv = v.toLowerCase()
    const named = x.path.some((g) => g.id === v || g.name.toLowerCase() === lv)
    // in:#<id>: exactly that group (its own links), as the stats card's Pinned figure counts them; else a group
    // whose name starts with "#" (P3-050)
    if (v.startsWith('#') ? x.groupId !== v.slice(1) && !named : !named) return false
  }
  return q.dates.every((f) => dateOk(link, f))
}

/** Whether `in:<v>` names a group: by id (`#<id>` or bare) or by name, case-insensitive. */
export function groupExists(c: Collection, v: string): boolean {
  const lv = v.toLowerCase()
  const id = v.startsWith('#') ? v.slice(1) : v
  const walk = (gs: Group[]): boolean => gs.some((g) => g.id === id || g.name.toLowerCase() === lv || walk(g.groups))
  return walk(c.groups)
}
