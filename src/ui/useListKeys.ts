import { useEffect } from 'react'
import type { Id, Link } from '../model/types'
import { useLibrary } from '../store/library'
import { isDragging } from './Dnd'
import { isTextTarget, navGroup } from './dom'
import { openLink } from './LinkList'

interface ListKeys {
  links: Link[]
  linkId: Id | null
  /** the selected link, when the list shows it */
  found?: Link
  readOnly: boolean
  trashView: boolean
  openCount: number
  openAll(): void
  askTrash(id: Id): void
  onMove(id: Id): void
  onEscape(): void
}

/** Undo/redo and the list keys: j/k, arrows, Enter, o, /, m, Delete. */
export function useListKeys({ links, linkId, found, readOnly, trashView, openCount, openAll, askTrash, onMove, onEscape }: ListKeys) {
  useEffect(() => {
    const { select, undo, redo } = useLibrary.getState()
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]') || isDragging()) return // a modal or a drag owns the keyboard
      if (e.key === 'Escape') onEscape()
      if (isTextTarget(e.target)) return
      const k = e.key.toLowerCase()
      if ((e.metaKey || e.ctrlKey) && !e.altKey && (k === 'z' || (k === 'y' && e.ctrlKey))) {
        e.preventDefault()
        if (k === 'y' || e.shiftKey) redo()
        else undo()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (trashView) return // the list keys act on a list that isn't shown
      const inList = e.target instanceof HTMLElement && e.target.getAttribute('role') === 'listbox'
      const i = links.findIndex((l) => l.id === linkId)
      let next = -1
      if (e.key === 'j' || (inList && e.key === 'ArrowDown')) next = Math.min(i + 1, links.length - 1)
      else if (e.key === 'k' || (inList && e.key === 'ArrowUp')) next = i < 0 ? 0 : Math.max(i - 1, 0)
      else if (e.key === 'Enter' && found && (inList || e.target === document.body)) openLink(found.url)
      else if (e.key === 'o' && !e.repeat && openCount) openAll()
      else if (e.key === '/') document.getElementById('search')?.focus()
      else if (e.key === 'm' && !readOnly && (navGroup(e.target) || found)) onMove(navGroup(e.target) ?? linkId!)
      else if ((e.key === 'Delete' || e.key === 'Backspace') && !readOnly && (navGroup(e.target) || (found && (inList || e.target === document.body))))
        askTrash(navGroup(e.target) ?? linkId!)
      else return
      e.preventDefault()
      if (next >= 0 && links[next]) select({ linkId: links[next].id })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [links, linkId, found, readOnly, trashView, openCount, openAll, askTrash, onMove, onEscape])
}
