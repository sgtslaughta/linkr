import { findLink } from '../model/tree'
import { useLibrary } from '../store/library'

const LIST = '.tiles[role=grid], .tiles-lens, .miller-col, [role=grid]'

/**
 * Undo, and when it leaves focus nowhere (the focused card or the Undo toast went away, so it sits on <body>):
 * make the first restored link current and focus the list, which shows it. Nothing visible: the list alone.
 */
export function undoKeepingFocus(): void {
  const lib = useLibrary.getState()
  const before = new Set(lib.collection.trash.map((e) => e.item.id))
  lib.undo()
  const { collection, select } = useLibrary.getState()
  const back = [...before].findLast((id) => !collection.trash.some((e) => e.item.id === id) && findLink(collection, id))
  requestAnimationFrame(() => {
    const a = document.activeElement
    if (a && a !== document.body && a.isConnected) return
    if (back) select({ linkId: back })
    document.querySelector<HTMLElement>(LIST)?.focus()
  })
}
