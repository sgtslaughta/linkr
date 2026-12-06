import { useEffect, useMemo, useState } from 'react'
import { useLibrary } from '../store/library'
import { search } from '../search/engine'
import type { Link } from '../model/types'

/** Rows rendered per search; `total` still counts every match. */
export const SEARCH_LIMIT = 300

export function useDebounced<T>(value: T, ms = 100): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export interface SearchView {
  active: boolean
  title: string
  links: Link[]
  total: number
  errors: string[]
}

/**
 * Results for the search box. Typing is debounced; the index is built lazily by `search()` on the
 * first search after an edit, so a library edit with no active search costs nothing here.
 */
export function useSearchView(query: string): SearchView {
  const collection = useLibrary((s) => s.collection)
  const settled = useDebounced(query)
  const active = query.trim() !== ''
  // The first keystroke searches at once; later ones wait for the pause.
  const q = !active ? '' : settled.trim() ? settled : query
  const result = useMemo(() => (q.trim() ? search(collection, q, new Date(), SEARCH_LIMIT) : null), [collection, q])
  return {
    active,
    title: `Search: ${query.trim()}`,
    links: useMemo(() => result?.hits.map((h) => h.link) ?? [], [result]),
    total: result?.total ?? 0,
    errors: result?.errors ?? [],
  }
}
