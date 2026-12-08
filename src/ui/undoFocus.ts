import { findLink } from '../model/tree'
import { useLibrary } from '../store/library'

const LIST = '.tiles[role=grid], .tiles-lens, .miller-col, [role=grid]'

/**
 * After a frame: make `id` current when it exists (`always`: even where focus is fine, as after Undo), and if focus fell
 * to <body> (the clicked control went away) focus the list.
 */
export function refocusList(id?: string, always = false): void {
  requestAnimationFrame(() => {
    const a = document.activeElement
    const lost = !a || a === document.body || !a.isConnected
    if (!lost && !always) return
    const { collection, select } = useLibrary.getState()
    if (id && findLink(collection, id)) select({ linkId: id })
    if (lost) document.querySelector<HTMLElement>(LIST)?.focus()
  })
}

/**
 * Undo, and when it leaves focus nowhere (the focused card or the Undo toast went away, so it sits on <body>):
 * make the first restored link current (always) and focus the list, which shows it.
 */
export function undoKeepingFocus(): void {
  const lib = useLibrary.getState()
  const before = new Set(lib.collection.trash.map((e) => e.item.id))
  lib.undo()
  const { collection } = useLibrary.getState()
  refocusList([...before].findLast((id) => !collection.trash.some((e) => e.item.id === id) && findLink(collection, id)), true)
}
