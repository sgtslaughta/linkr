import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLibrary } from '../store/library'
import { search } from '../search/engine'
import type { Link } from '../model/types'
import { isSafeUrl } from '../model/url'

/** Rows rendered per search; `total` still counts every match. */
export const SEARCH_LIMIT = 300

/** `value`, once it has held still for `ms`. A falsy value (e.g. a cleared box) passes at once. */
export function useDebounced<T>(value: T, ms = 100): T {
  const [v, setV] = useState(value)
  if (!value && v !== value) setV(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

const safeCount = (c: Parameters<typeof search>[0], q: string) => search(c, q, new Date()).hits.filter((h) => isSafeUrl(h.link.url)).length

/** The list title's prefix in search mode. */
export const SEARCH_TITLE = 'Search: '

export interface SearchView {
  active: boolean
  title: string
  links: Link[]
  total: number
  /** Parse errors, once typing has paused. */
  errors: string[]
  /** Every match, uncapped; computed on call (e.g. Open all). */
  everyLink(): Link[]
  /** Matches with a safe URL: what Open all would open. */
  openable: number
}

/**
 * Results for the search box. Typing is debounced; the index is built lazily by `search()` on the
 * first search after an edit, so a library edit with no active search costs nothing here.
 */
export function useSearchView(query: string): SearchView {
  const collection = useLibrary((s) => s.collection)
  const settled = useDebounced(query)
  const active = query.trim() !== ''
  // The first keystroke searches at once; later ones wait for the pause. A settled value that isn't
  // an edit of the current query (cleared, then retyped) is stale: search the query itself.
  const related = settled.trim() && (query.startsWith(settled) || settled.startsWith(query))
  const q = !active ? '' : related ? settled : query
  const result = useMemo(() => (q.trim() ? search(collection, q, new Date(), SEARCH_LIMIT) : null), [collection, q])
  return {
    active,
    title: `${SEARCH_TITLE}${query.trim()}`,
    links: useMemo(() => result?.hits.map((h) => h.link) ?? [], [result]),
    total: result?.total ?? 0,
    errors: q === query ? (result?.errors ?? []) : [],
    openable: useMemo(() => (result && result.total > result.hits.length ? safeCount(collection, q) : (result?.hits.filter((h) => isSafeUrl(h.link.url)).length ?? 0)), [result, collection, q]),
    everyLink: useCallback(() => (q.trim() ? search(collection, q, new Date()).hits.map((h) => h.link) : []), [collection, q]),
  }
}
