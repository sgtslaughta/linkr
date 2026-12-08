import { findLink } from '../model/tree'
import { useLibrary } from '../store/library'

const LIST = '.tiles[role=grid], .tiles-lens, .miller-col, [role=grid]'

/** After frame, if focus fell to <body> (the clicked control went away): make `id` current when it exists, then focus the list. */
export function refocusList(id?: string): void {
  requestAnimationFrame(() => {
    const a = document.activeElement
    if (a && a !== document.body && a.isConnected) return
    const { collection, select } = useLibrary.getState()
    if (id && findLink(collection, id)) select({ linkId: id })
    document.querySelector<HTMLElement>(LIST)?.focus()
  })
}

/**
 * Undo, and when it leaves focus nowhere (the focused card or the Undo toast went away, so it sits on <body>):
 * make the first restored link current and focus the list, which shows it. Nothing visible: the list alone.
 */
export function undoKeepingFocus(): void {
  const lib = useLibrary.getState()
  const before = new Set(lib.collection.trash.map((e) => e.item.id))
  lib.undo()
  const { collection } = useLibrary.getState()
  refocusList([...before].findLast((id) => !collection.trash.some((e) => e.item.id === id) && findLink(collection, id)))
}
