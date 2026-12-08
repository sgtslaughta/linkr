import MiniSearch from 'minisearch'
import type { Collection, Id, Link } from '../model/types'
import { flattenLinks, matchesFilters, type LinkCtx } from './filter'
import { parseQuery } from './query'

export interface Hit {
  link: Link
  groupId: Id
  /** Group path, e.g. 'Dev / Rust'. */
  path: string
}

interface Index {
  ctx: LinkCtx[]
  byId: Map<Id, LinkCtx>
  mini: MiniSearch<Link>
}

// immer yields a new Collection object per edit, so identity is a valid cache key.
const cache = new WeakMap<Collection, Index>()

function indexOf(c: Collection): Index {
  let idx = cache.get(c)
  if (idx) return idx
  const ctx = flattenLinks(c)
  const mini = new MiniSearch<Link>({
    fields: ['title', 'short', 'tags', 'desc', 'notes', 'url'],
    extractField: (l, f) => {
      switch (f) {
        case 'id': return l.id
        case 'title': return l.title
        case 'short': return l.short
        case 'tags': return (l.tags ?? []).join(' ')
        case 'desc': return l.desc
        case 'notes': return l.notes
        case 'url': return l.url
        default: return undefined
      }
    },
  })
  mini.addAll(ctx.map((x) => x.link))
  idx = { ctx, byId: new Map(ctx.map((x) => [x.link.id, x])), mini }
  cache.set(c, idx)
  return idx
}

/**
 * Callers should build lazily: the index is built on the first search after an
 * edit (new Collection object), never eagerly on every store change.
 */
export function search(
  c: Collection,
  query: string,
  now: Date,
  limit = Infinity,
): { hits: Hit[]; total: number; errors: string[] } {
  const q = parseQuery(query, now)
  const { ctx, byId, mini } = indexOf(c)
  const text = q.text.trim().replace(/^lr-(?=\S)/i, '') // a typed catalog number (LR-GH, P2-005) finds its shortname
  let found: LinkCtx[]
  if (!text) found = ctx
  else {
    found = []
    const results = mini.search(text, {
      prefix: true,
      fuzzy: 0.2,
      combineWith: 'AND',
      boost: { short: 4, title: 2, tags: 1.5 },
    })
    for (const r of results) {
      const x = byId.get(r.id as Id)
      if (x) found.push(x)
    }
  }
  const matched = found.filter((x) => matchesFilters(x, q, c.settings))
  if (text) {
    const lt = text.toLowerCase()
    const i = matched.findIndex((x) => x.link.short?.toLowerCase() === lt)
    if (i > 0) matched.unshift(...matched.splice(i, 1))
  }
  const hits = matched.slice(0, limit).map((x) => ({
    link: x.link,
    groupId: x.groupId,
    path: x.path.map((g) => g.name).join(' / '),
  }))
  return { hits, total: matched.length, errors: q.errors }
}
