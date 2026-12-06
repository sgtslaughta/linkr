import { create } from 'zustand'
import { compactTable, type TableSettings } from '../../model/tableSettings'
import { useLibrary } from '../../store/library'

interface TableUi {
  /** the filter row is shown (session only) */
  open: boolean
  /** changes not yet written: a drag in progress, or keys/typing waiting for IDLE_MS */
  draft: TableSettings | null
  /** a read-only library keeps its table state here, for this session (as rememberView) */
  session: TableSettings | null
}

export const useTableUi = create<TableUi>(() => ({ open: false, draft: null, session: null }))
export const toggleFilterRow = () => useTableUi.setState((s) => ({ open: !s.open }))

const EMPTY: TableSettings = {}
export const IDLE_MS = 400

const pick = (draft: TableSettings | null, session: TableSettings | null, readOnly: boolean, stored?: TableSettings) =>
  draft ?? (readOnly ? session : null) ?? stored ?? EMPTY

/** The table state in effect: a pending draft, else the session copy (read-only), else `settings.table`. */
export function useTable(): TableSettings {
  const stored = useLibrary((s) => s.collection.settings.table)
  const readOnly = useLibrary((s) => s.readOnly)
  const draft = useTableUi((s) => s.draft)
  const session = useTableUi((s) => s.session)
  return pick(draft, session, readOnly, stored)
}

let timer: ReturnType<typeof setTimeout> | undefined

/**
 * Change the table state. `now` writes at once (one undo step); `idle` writes after IDLE_MS without
 * another change (keyboard resize, typing a filter); `drag` holds it until commitTable (pointerup).
 */
export function setTable(fn: (t: TableSettings) => TableSettings, when: 'now' | 'idle' | 'drag' = 'now') {
  const { draft, session } = useTableUi.getState()
  const { collection, readOnly } = useLibrary.getState()
  useTableUi.setState({ draft: fn(pick(draft, session, readOnly, collection.settings.table)) })
  clearTimeout(timer)
  if (when === 'now') commitTable()
  else if (when === 'idle') timer = setTimeout(commitTable, IDLE_MS)
}

/** Write the draft: one store.edit, or the session copy when read-only. */
export function commitTable() {
  clearTimeout(timer)
  const { draft } = useTableUi.getState()
  if (!draft) return
  const next = compactTable(draft)
  const lib = useLibrary.getState()
  if (lib.readOnly) useTableUi.setState({ session: next ?? EMPTY, draft: null })
  else {
    if (JSON.stringify(next) !== JSON.stringify(lib.collection.settings.table)) {
      committing = true
      try {
        lib.edit((c) => {
          if (next) c.settings.table = next
          else delete c.settings.table
        })
      } finally {
        committing = false
      }
    }
    useTableUi.setState({ draft: null })
  }
}

let committing = false
/**
 * A pending draft belongs to the library and table state it was made on. Another library (a load keeps
 * `rev`), or an undo, redo or sync that changes settings.table, drops it instead of writing it there.
 * A load also drops the read-only session copy.
 */
useLibrary.subscribe((s, prev) => {
  if (s.collection === prev.collection || committing) return
  const loaded = s.rev === prev.rev
  if (!loaded && s.collection.settings.table === prev.collection.settings.table) return
  clearTimeout(timer)
  useTableUi.setState(loaded ? { draft: null, session: null } : { draft: null })
})
