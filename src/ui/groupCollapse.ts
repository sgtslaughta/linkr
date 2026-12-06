import { useEffect, useMemo, useRef, useState } from 'react'
import type { Id } from '../model/types'
import type { GroupRow } from './groupFilter'

/** Collapsed group ids per library and device: UI state in localStorage, never the YAML. */
export const collapseKey = (lib: string) => `linkr:nav-collapsed:${lib}`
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

/**
 * Which groups are collapsed in library `lib`. Writes prune ids that are gone (or lost their subgroups).
 * The shown group's ancestors open whenever it changes (picked here, from search, the palette or Move).
 */
export function useGroupCollapse(lib: string, index: GroupRow[], groupId: Id | null) {
  const [state, setState] = useState(() => ({ lib, stored: read(lib), opened: null as Id | null }))
  const def = useMemo(() => defaultCollapsed(index), [index])
  const ancOf = (id: Id | null) => index.find((r) => r.id === id)?.anc ?? []
  const pruned = (next: Iterable<Id>) => {
    const branches = new Set(index.filter((r) => r.kids).map((r) => r.id))
    return new Set([...next].filter((id) => branches.has(id)))
  }
  // render-time adjustments: another library, or a newly shown group whose path must open
  // (it may arrive before its library loads, so only once it is in the index)
  const fresh = state.lib === lib ? state : { lib, stored: read(lib), opened: null }
  let next = fresh
  if (groupId && groupId !== fresh.opened && index.some((r) => r.id === groupId)) {
    const anc = ancOf(groupId)
    const base = fresh.stored ?? def
    next = { lib, stored: anc.some((a) => base.has(a)) ? pruned([...base].filter((a) => !anc.includes(a))) : fresh.stored, opened: groupId }
  }
  if (next !== state) setState(next)
  const { stored, opened } = next
  const collapsed = stored ?? def

  // persist what changed here (not what was just read)
  const written = useRef(state.stored)
  useEffect(() => {
    if (!state.stored || state.stored === written.current) return
    written.current = state.stored
    try {
      localStorage.setItem(collapseKey(state.lib), JSON.stringify([...state.stored]))
    } catch {
      /* private mode / quota: still toggles for this session */
    }
  }, [state])

  const save = (next: Iterable<Id>) => setState({ lib, stored: pruned(next), opened })
  return {
    collapsed,
    setOpen: (id: Id, open: boolean) => save(open ? [...collapsed].filter((x) => x !== id) : [...collapsed, id]),
    expandAll: () => save([]),
    collapseAll: () => {
      const keep = ancOf(groupId)
      save(index.filter((r) => r.kids && !keep.includes(r.id)).map((r) => r.id))
    },
  }
}
