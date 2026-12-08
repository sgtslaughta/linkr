import { create } from 'zustand'
import { collectLinks } from '../../model/tree'
import type { Id } from '../../model/types'
import { useLibrary } from '../../store/library'
import { useSources } from '../../storage/connect'

/**
 * The multi-selection: link ids in a UI store (never saved). It survives scrolling, sorting and search;
 * ids that leave the library drop out, and a library switch clears it. `anchor` starts Shift ranges.
 */
export const useSelection = create<{ ids: ReadonlySet<Id>; anchor: Id | null }>(() => ({ ids: new Set(), anchor: null }))

/** Toggle `id`; an empty selection first takes `seed` (the link the detail pane shows). */
export function toggleIds(ids: ReadonlySet<Id>, id: Id, seed?: Id | null): Set<Id> {
  const next = new Set(ids)
  if (!next.size && seed && seed !== id) next.add(seed)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

/** Every id from `from` to `to` in `order`, either way round; just `to` when `from` isn't shown. */
export function rangeIds(order: Id[], to: Id, from?: Id | null): Set<Id> {
  const j = order.indexOf(to)
  const i = from ? order.indexOf(from) : -1
  if (i < 0 || j < 0) return new Set([to])
  return new Set(order.slice(Math.min(i, j), Math.max(i, j) + 1))
}

/** The list's visible links in order (after lens, sort, column filters), kept by Shell for ranges and select all. */
export const shown = { order: [] as Id[] }

const get = () => useSelection.getState()
const set = (ids: Set<Id>, anchor = get().anchor) => useSelection.setState({ ids, anchor })
const current = () => useLibrary.getState().selection.linkId

export const selection = {
  toggle: (id: Id, seed: Id | null = current()) => set(toggleIds(get().ids, id, seed), id),
  /** Shift: the range from the anchor (else the current link) to `id`, in visible order. */
  range(id: Id, order = shown.order, from: Id | null = get().anchor ?? current()) {
    set(rangeIds(order, id, from), from ?? id)
  },
  addAll: (ids: Id[]) => set(new Set([...get().ids, ...ids])),
  removeAll(ids: Id[]) {
    const out = new Set(ids)
    set(new Set([...get().ids].filter((id) => !out.has(id))))
  },
  clear: () => (get().ids.size || get().anchor) && useSelection.setState({ ids: new Set(), anchor: null }),
}

// Deleted, trashed or merged-away links drop out; a link's own edits keep it.
useLibrary.subscribe((s, p) => {
  const { ids } = get()
  if (s.collection === p.collection || !ids.size) return
  const live = new Set(s.collection.groups.flatMap((g) => collectLinks(g, true)).map((l) => l.id))
  const kept = [...ids].filter((id) => live.has(id))
  if (kept.length !== ids.size) set(new Set(kept))
})
// Another library: nothing carries over.
useSources.subscribe((s, p) => void (s.activeId !== p.activeId && selection.clear()))
