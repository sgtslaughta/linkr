import { collectLinks } from '../model/tree'
import type { Collection, Id } from '../model/types'
import { isSafeUrl } from '../model/url'

export type GoResult = { kind: 'redirect'; url: string; id: Id } | { kind: 'palette'; q: string }

/** Redirects only to a stored, safe, live link; trash and archived never match. */
export function resolveGo(c: Collection, q: string): GoResult {
  const t = q.trim()
  const key = t.toLowerCase()
  if (key) {
    for (const g of c.groups) {
      const hit = collectLinks(g, true).find(
        (l) => l.short?.trim().toLowerCase() === key && isSafeUrl(l.url),
      )
      if (hit) return { kind: 'redirect', url: hit.url, id: hit.id }
    }
  }
  return { kind: 'palette', q: t }
}
