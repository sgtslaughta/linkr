import type { Link } from '../model/types'
import { fetchSiteMeta, titleFromUrl, type SiteMeta } from './siteMeta'

/** A link whose title is empty or just its URL, or that has no description. */
export const titleMissing = (l: Pick<Link, 'title' | 'url'>) => !l.title.trim() || l.title.trim() === l.url.trim()
export const descMissing = (l: Pick<Link, 'desc'>) => !l.desc?.trim()
export const needsFill = (l: Link) => titleMissing(l) || descMissing(l)

export interface Proposal {
  id: string
  url: string
  oldTitle: string
  oldDesc: string
  title?: string
  desc?: string
}

/** What to propose for `l` given what the page said (null: nothing). The URL fallback only fills an empty title. */
export function propose(l: Link, meta: SiteMeta | null): Proposal | null {
  const title = titleMissing(l) ? (meta?.title ?? (l.title.trim() ? undefined : titleFromUrl(l.url) || undefined)) : undefined
  const desc = descMissing(l) ? meta?.description : undefined
  const changed = (title && title !== l.title) || desc
  return changed ? { id: l.id, url: l.url, oldTitle: l.title, oldDesc: l.desc ?? '', title, desc } : null
}

/**
 * Look up every link in `links` (at most `concurrency` at a time) and collect the proposals.
 * `onProgress(checked)` fires after each link; aborting stops starting new lookups and returns what was found.
 */
export async function lookupAll(links: Link[], signal: AbortSignal, onProgress: (checked: number) => void, concurrency = 4): Promise<Proposal[]> {
  const out: Proposal[] = []
  let next = 0
  let checked = 0
  const worker = async () => {
    while (!signal.aborted && next < links.length) {
      const l = links[next++]
      const p = propose(l, await fetchSiteMeta(l.url, signal, { follow: false }))
      if (signal.aborted) return
      if (p) out.push(p)
      onProgress(++checked)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, links.length) }, worker))
  return links.flatMap((l) => out.find((p) => p.id === l.id) ?? []) // in library order
}
