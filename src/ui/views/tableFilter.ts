import type { Link, Settings } from '../../model/types'
import type { TableSettings } from '../../model/tableSettings'
import { keyFn } from './tableSort'

type Filters = TableSettings['filters']
const DAY = 864e5

export const activeFilters = (f: Filters) => Object.values(f ?? {}).filter(Boolean).length

/** `v` or one of its subtags: 'dev' matches 'dev/rust', not 'devops'. */
const tagHit = (tags: string[] | undefined, v: string) => !!tags?.some((t) => t === v || t.startsWith(`${v}/`))

/**
 * The column filters, combined with AND. Text: case-insensitive contains (title also searches the
 * description, domain the whole URL). Type: its label. Tags: hierarchical. Dates: within the last N days.
 */
export function filterRows(links: Link[], f: Filters, settings: Settings, now = Date.now()): Link[] {
  const tests: ((l: Link) => boolean)[] = []
  const has = (s: string | undefined, v: string) => !!s?.toLowerCase().includes(v.toLowerCase())
  for (const [k, v] of Object.entries(f ?? {})) {
    if (!v) continue
    if (k === 'title') tests.push((l) => has(l.title, v) || has(l.desc, v))
    else if (k === 'domain') tests.push((l) => has(l.url, v))
    else if (k === 'short') tests.push((l) => has(l.short, v))
    else if (k === 'tags') tests.push((l) => tagHit(l.tags, v))
    else if (k === 'type') {
      const type = keyFn('type', settings)
      tests.push((l) => type(l) === v)
    } else if (k === 'added' || k === 'updated') tests.push((l) => Date.parse(l[k]) >= now - Number(v) * DAY)
  }
  return tests.length ? links.filter((l) => tests.every((t) => t(l))) : links
}

const sorted = (s: Set<string>) => [...s].sort((a, b) => a.localeCompare(b))

/** Every tag and each of its parents ('dev/rust' gives 'dev' too). */
export function tagOptions(links: Link[]): string[] {
  const out = new Set<string>()
  for (const l of links) for (const t of l.tags ?? []) t.split('/').forEach((_, i, p) => out.add(p.slice(0, i + 1).join('/')))
  return sorted(out)
}

export function typeOptions(links: Link[], settings: Settings): string[] {
  const type = keyFn('type', settings)
  return sorted(new Set(links.map(type)))
}
