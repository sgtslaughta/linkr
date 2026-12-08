import { create } from 'zustand'
import { findGroup, findLink, moveLink } from '../../model/tree'
import { trashItem } from '../../model/trash'
import type { Collection, Id, Link } from '../../model/types'
import { useLibrary } from '../../store/library'
import { toast } from '../kit/toast'
import { plural } from '../../text/plural'
import { readOnlyWhy } from '../useExternalDrop'
import { shown } from './store'
import { refocusList, undoKeepingFocus } from '../undoFocus'

const lib = () => useLibrary.getState()
const undo = { label: 'Undo', run: undoKeepingFocus }
const now = () => new Date().toISOString()

/** Tags typed as a comma list (the link form's rule): trimmed, no empties, each once. */
export const parseTags = (input: string) => [...new Set(input.split(',').map((t) => t.trim()).filter(Boolean))]

/** The selected links that still exist, in selection order. */
export const linksOf = (c: Collection, ids: Iterable<Id>): Link[] => [...ids].flatMap((id) => findLink(c, id)?.link ?? [])

/** Every tag on any of `links`, with how many carry it, by name. */
export function tagsIn(links: Link[]): [string, number][] {
  const m = new Map<string, number>()
  for (const l of links) for (const t of l.tags ?? []) m.set(t, (m.get(t) ?? 0) + 1)
  return [...m].sort((a, b) => a[0].localeCompare(b[0]))
}

/** More than half pinned: the toggle unpins. */
export const mostlyPinned = (links: Link[]) => links.filter((l) => l.pinned).length * 2 > links.length

/** Which bulk dialog is open (the bar opens it, Shell renders it). */
export const useBulkDialog = create<{ open: 'tags' | 'move' | null }>(() => ({ open: null }))

/** A mutating action on a read-only library says why instead of doing nothing. */
const guard = () => (lib().readOnly ? (toast(readOnlyWhy()), false) : true)

/** One edit over the selected links: one undo step. Returns how many it changed. */
function each(ids: Iterable<Id>, change: (l: Link, d: Collection) => boolean | void): number {
  let n = 0
  lib().edit((d) => {
    for (const l of linksOf(d, ids)) if (change(l, d) !== false) n++
  })
  return n
}

/** Bulk edits: each is one undo step and one toast. */
export const bulk = {
  /** The Tags dialog's Apply: add and remove tags across the selected links in one edit. */
  setTags(ids: Iterable<Id>, add: string[], remove: string[]) {
    if (!guard()) return
    const n = each(ids, (l) => {
      const next = [...new Set([...(l.tags ?? []).filter((t) => !remove.includes(t)), ...add])]
      if (next.length === (l.tags?.length ?? 0) && next.every((t, i) => l.tags![i] === t)) return false
      if (next.length) l.tags = next
      else delete l.tags
      l.updated = now()
    })
    if (n) toast(`Updated tags on ${plural(n, 'link')}`, undo)
  },
  move(ids: Iterable<Id>, to: Id) {
    if (!guard()) return
    const n = each(ids, (l, d) => {
      const dest = findGroup(d, to)
      if (!dest || findLink(d, l.id)?.group.id === to) return false
      moveLink(d, l.id, to, dest.links.length)
    })
    if (n) toast(`Moved ${plural(n, 'link')} to ${findGroup(lib().collection, to)?.name ?? 'the group'}`, undo)
  },
  pin(ids: Iterable<Id>, on: boolean) {
    if (!guard()) return
    const n = each(ids, (l) => {
      if (!!l.pinned === on) return false
      if (on) l.pinned = true
      else delete l.pinned
    })
    if (n) toast(`${on ? 'Pinned' : 'Unpinned'} ${plural(n, 'link')}`, undo)
  },
  trash(ids: Iterable<Id>) {
    if (!guard()) return
    const at = new Date()
    const list = [...ids]
    const n = linksOf(lib().collection, list).length
    const seen = new Set(shown.order)
    const away = list.filter((id) => !seen.has(id)).length
    // the link that takes the trashed ones' place in the list: the next shown after the first, else the one before
    const gone = new Set(list)
    const at0 = shown.order.findIndex((id) => gone.has(id))
    const next = at0 < 0 ? undefined : (shown.order.slice(at0).find((id) => !gone.has(id)) ?? shown.order.slice(0, at0).findLast((id) => !gone.has(id)))
    lib().edit((d) => list.forEach((id) => findLink(d, id) && trashItem(d, id, at)))
    refocusList(next)
    if (n) toast(`Moved ${plural(n, 'link')} to Trash${away ? ` (${away.toLocaleString()} not shown)` : ''}`, undo)
  },
  copy(ids: Iterable<Id>) {
    const urls = linksOf(lib().collection, ids).map((l) => l.url)
    navigator.clipboard?.writeText(urls.join('\n')).then(
      () => toast.success(`Copied ${plural(urls.length, 'URL')}`),
      () => toast.error('Copying failed: the browser blocked the clipboard'),
    )
  },
}
