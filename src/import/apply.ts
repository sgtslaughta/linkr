import { mergeLinkInto, normalizeUrl } from '../model/dedup'
import { newId } from '../model/ids'
import { findGroup } from '../model/tree'
import type { Collection, Group, Id, Link } from '../model/types'
import type { ImportGroup, ImportLink, ImportResult } from './types'

export type DupStrategy = 'skip' | 'merge' | 'keep'
export type ImportTarget = { kind: 'new'; name: string } | { kind: 'group'; groupId: Id }
export interface ImportSummary {
  added: number
  merged: number
  skipped: number
  groups: number
  unsafe: number
  shortsDropped: number
  /** Titles (or addresses) of the file's links already in the library, in file order: the import preview lists them. */
  dupTitles?: string[]
}

const day = (now: Date) => now.toISOString().slice(0, 10)

export function importSourceTag(format: ImportResult['format'] | 'drop', now: Date): string {
  const prefix = format === 'html' ? 'browser-import' : format === 'linkr' ? 'linkr-import' : 'drop'
  return `${prefix}-${day(now)}`
}

export function defaultImportName(now: Date): string {
  return `Imported ${day(now)}`
}

/** Visit every group and link in live tree and trash. */
function walkAll(c: Collection, onGroup: (g: Group) => void, onLink: (l: Link, live: boolean) => void) {
  const walkGroup = (g: Group, live: boolean) => {
    onGroup(g)
    g.links.forEach((l) => onLink(l, live))
    g.groups.forEach((s) => walkGroup(s, live))
  }
  c.groups.forEach((g) => walkGroup(g, true))
  for (const t of c.trash) {
    if (Array.isArray((t.item as Group).links)) walkGroup(t.item as Group, false)
    else onLink(t.item as Link, false)
  }
}

export function applyImport(
  c: Collection,
  r: ImportResult,
  target: ImportTarget,
  strategy: DupStrategy,
  now: Date = new Date(),
): ImportSummary {
  const stamp = now.toISOString()
  const tag = importSourceTag(r.format, now)
  const summary: ImportSummary = {
    added: 0, merged: 0, skipped: 0, groups: 0, unsafe: r.skipped.length, shortsDropped: 0, dupTitles: [],
  }
  const ids = new Set<string>()
  const shorts = new Set<string>()
  const byUrl = new Map<string, Link>()
  walkAll(
    c,
    (g) => ids.add(g.id),
    (l, live) => {
      ids.add(l.id)
      if (l.short) shorts.add(l.short)
      if (live) {
        const key = normalizeUrl(l.url)
        if (!byUrl.has(key)) byUrl.set(key, l)
      }
    },
  )
  const fresh = (kind: 'link' | 'group'): Id => {
    let id = newId(kind)
    while (ids.has(id)) id = newId(kind)
    ids.add(id)
    return id
  }
  const shortFree = (s: string) => !shorts.has(s)

  const addLinks = (into: Group, links: ImportLink[]) => {
    for (const il of links) {
      const key = normalizeUrl(il.url)
      const existing = byUrl.get(key)
      if (existing) summary.dupTitles!.push(il.title || il.url)
      if (existing && strategy === 'skip') {
        summary.skipped++
        continue
      }
      if (existing && strategy === 'merge') {
        if (il.short && !existing.short && shorts.has(il.short)) summary.shortsDropped++
        const had = existing.short
        mergeLinkInto(existing, il as Partial<Link>, shortFree)
        if (!had && existing.short) shorts.add(existing.short)
        summary.merged++
        continue
      }
      const link: Link = {
        ...il,
        id: fresh('link'),
        added: il.added ?? stamp,
        updated: il.updated ?? stamp,
        source: typeof il.source === 'string' && il.source ? il.source : tag,
      } as Link
      if (link.short) {
        if (shorts.has(link.short)) {
          delete link.short
          summary.shortsDropped++
        } else shorts.add(link.short)
      }
      into.links.push(link)
      if (!byUrl.has(key)) byUrl.set(key, link)
      summary.added++
    }
  }
  const makeGroup = (ig: ImportGroup): Group => {
    summary.groups++
    const g: Group = {
      ...ig,
      id: fresh('group'),
      added: ig.added ?? stamp,
      updated: ig.updated ?? stamp,
      links: [],
      groups: [],
    }
    addLinks(g, ig.links)
    g.groups = ig.groups.map(makeGroup)
    return g
  }

  let dest: Group
  if (target.kind === 'new') {
    summary.groups++
    dest = {
      id: fresh('group'), name: target.name, added: stamp, updated: stamp, links: [], groups: [],
    }
    c.groups.push(dest)
  } else {
    const g = findGroup(c, target.groupId)
    if (!g) throw new Error(`Group not found: ${target.groupId}`)
    dest = g
  }
  addLinks(dest, r.root.links)
  dest.groups.push(...r.root.groups.map(makeGroup))
  return summary
}

/** Must be called on a snapshot, not an immer draft (structuredClone cannot clone a Proxy). */
export function planImport(
  c: Collection,
  r: ImportResult,
  target: ImportTarget,
  strategy: DupStrategy,
): ImportSummary {
  return applyImport(structuredClone(c), r, target, strategy)
}
