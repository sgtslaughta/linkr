import { useEffect } from 'react'
import type { Id } from '../../model/types'
import { useLibrary } from '../../store/library'
import { isDragging } from '../Dnd'
import { gridStep, gridsOf } from '../views/gridStep'
import { selection, shown, useSelection } from './store'

const EXTEND: Record<string, 1 | -1> = { ArrowDown: 1, ArrowUp: -1, J: 1, K: -1, j: 1, k: -1 }

/**
 * Multi-selection keys, ahead of every other handler (capture): Esc clears a selection first (outside
 * modals and menus). In the list only (Start: its main; Columns: a link option): Space toggles the cursor's link, Shift+↑/↓ (or Shift+J/K) extend
 * the range from the anchor, Ctrl/Cmd+A selects every visible link. `pick` moves the cursor.
 */
export function useSelectionKeys(pick: (id: Id) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || document.querySelector('[aria-modal="true"]') || isDragging()) return
      const t = e.target instanceof HTMLElement ? e.target : null
      if (e.key === 'Escape') {
        if (!useSelection.getState().ids.size || t?.closest('[role=menu], dialog')) return
        selection.clear()
      } else {
        // Start has no listbox (the list itself takes focus); Columns focuses its link options
        if (!t?.matches('main [role=listbox], main [role=grid], main[data-view=start], main .miller-link') || e.altKey) return
        const mod = e.ctrlKey || e.metaKey
        const cur = useLibrary.getState().selection.linkId
        const order = shown.order
        if (mod && !e.shiftKey && e.key.toLowerCase() === 'a') selection.addAll(order)
        else if (e.key === ' ' && !mod && !e.shiftKey) {
          if (!cur) return
          selection.toggle(cur, null)
        } else if (e.key in EXTEND && e.shiftKey && !mod) {
          const dir = EXTEND[e.key]
          const i = cur ? order.indexOf(cur) : -1
          const g = t.matches('.tiles') && e.key.startsWith('Arrow') ? gridsOf(t) : null // cards: ↑/↓ go a row
          const next = i < 0 ? 0 : g ? gridStep(g.sizes, g.cols, i, dir) : Math.min(Math.max(i + dir, 0), order.length - 1)
          const to = order[next]
          if (!to) return
          selection.range(to, order, useSelection.getState().anchor ?? cur ?? to)
          pick(to)
        } else return
      }
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [pick])
}
