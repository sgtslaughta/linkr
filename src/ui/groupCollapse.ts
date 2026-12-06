import { useEffect, useMemo, useRef, useState } from 'react'
import type { Id } from '../model/types'
import { navCollapseKey as collapseKey } from '../storage/connect'
import type { GroupRow } from './groupFilter'

export { collapseKey }
/** above this many groups a library with no stored state opens at the top level only */
const OPEN_ALL_UPTO = 50

function read(lib: string): Set<Id> | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(collapseKey(lib)) ?? 'null')
    return Array.isArray(v) ? new Set(v.filter((x): x is string => typeof x === 'string')) : null
  } catch {
    return null
  }
}

/** No stored state: everything open, or for a big library the top level open and deeper branches shut. */
export const defaultCollapsed = (index: GroupRow[]) =>
  new Set(index.length > OPEN_ALL_UPTO ? index.filter((r) => r.depth > 0 && r.kids).map((r) => r.id) : [])

type State = { lib: string; stored: Set<Id> | null; prev: Id | null; writes: number }

/**
 * Which groups are collapsed in library `lib` (localStorage per device, never the YAML). VS Code style reveal:
 * - storage changes only on user acts: toggles, expand / collapse all, and a selection change, which opens
 *   the path to the new group (from the nav, search, the palette, Move…). Mount, reload and library loads write nothing.
 * - with nothing stored the default is derived, with the shown group's path open.
 * - collapsing an ancestor of the shown group by hand is allowed and kept (the row marks it).
 * Writes prune ids that are gone or lost their subgroups; another tab's writes are picked up (last write wins).
 */
export function useGroupCollapse(lib: string, index: GroupRow[], groupId: Id | null) {
  const [state, setState] = useState<State>(() => ({ lib, stored: read(lib), prev: groupId, writes: 0 }))
  const def = useMemo(() => defaultCollapsed(index), [index])
  const ancOf = (id: Id | null) => index.find((r) => r.id === id)?.anc ?? []
  const has = (id: Id | null) => !!id && index.some((r) => r.id === id)
  const pruned = (ids: Iterable<Id>) => {
    const branches = new Set(index.filter((r) => r.kids).map((r) => r.id))
    return new Set([...ids].filter((id) => branches.has(id)))
  }
  const effective = (stored: Set<Id> | null, sel: Id | null) => stored ?? new Set([...def].filter((id) => !ancOf(sel).includes(id)))

  // render-time adjustments: another library; a selection change to a group in this library
  let next: State = state.lib === lib ? state : { lib, stored: read(lib), prev: groupId, writes: state.writes }
  if (groupId && groupId !== next.prev && has(groupId)) {
    // a library load swaps the selection too: only a move away from a group of this library reveals
    const base = effective(next.stored, next.prev) // as it was on screen before the change
    const anc = ancOf(groupId)
    const reveal = has(next.prev) && anc.some((a) => base.has(a))
    next = reveal ? { ...next, stored: pruned([...base].filter((a) => !anc.includes(a))), prev: groupId, writes: next.writes + 1 } : { ...next, prev: groupId }
  }
  if (next !== state) setState(next)
  const collapsed = effective(next.stored, groupId)

  // persist the user's acts (never what was just read)
  const written = useRef(0)
  useEffect(() => {
    if (state.writes === written.current || !state.stored) return
    written.current = state.writes
    try {
      localStorage.setItem(collapseKey(state.lib), JSON.stringify([...state.stored]))
    } catch {
      /* private mode / quota: still toggles for this session */
    }
  }, [state])
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === collapseKey(lib)) setState((s) => (s.lib === lib ? { ...s, stored: read(lib) } : s))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [lib])

  const save = (ids: Iterable<Id>) => setState({ ...next, stored: pruned(ids), writes: next.writes + 1 })
  return {
    collapsed,
    setOpen: (id: Id, open: boolean) => save(open ? [...collapsed].filter((x) => x !== id) : [...collapsed, id]),
    expandAll: () => save([]),
    collapseAll: () => save(index.filter((r) => r.kids).map((r) => r.id)),
    /** ids of the shown group's ancestors (to mark a collapsed one) */
    selAnc: ancOf(groupId),
  }
}
