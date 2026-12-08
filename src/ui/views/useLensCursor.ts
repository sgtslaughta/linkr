import { useCallback, useMemo, useState } from 'react'
import type { Id, Link } from '../../model/types'
import { useLibrary } from '../../store/library'
import { activeBucket, type Bucket } from '../../views/lens'

/**
 * Which copy of the selected link is active in a lens, where a link can show in two buckets.
 * The clicked (or stepped-to) copy stays active while its bucket holds the link; else the first copy.
 * j/k walk every copy in bucket order, continuing from the active one.
 */
export function useLensCursor(buckets: Bucket[] | null, links: Link[]) {
  const linkId = useLibrary((s) => s.selection.linkId)
  const [prefer, setPrefer] = useState<number | null>(null)
  const at = buckets ? activeBucket(buckets, linkId, prefer) : -1
  const entries = useMemo(() => buckets?.flatMap((b, i) => b.links.map((l) => ({ l, b: i }))) ?? null, [buckets])
  const keyLinks = useMemo(() => entries?.map((e) => e.l) ?? links, [entries, links])
  const cursor = entries ? entries.findIndex((e) => e.b === at && e.l.id === linkId) : undefined
  const pick = useMemo(
    () => entries && ((i: number) => (setPrefer(entries[i].b), useLibrary.getState().select({ linkId: entries[i].l.id }))),
    [entries],
  )
  const onSelect = useCallback((id: Id, bucket?: number) => (setPrefer(bucket ?? null), useLibrary.getState().select({ linkId: id })), [])
  return { activeBucket: at, keyLinks, cursor, pick: pick ?? undefined, onSelect, reset: () => setPrefer(null) }
}
