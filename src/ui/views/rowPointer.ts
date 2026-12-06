import { useRef, type FocusEvent, type MouseEvent, type PointerEvent } from 'react'
import type { Link } from '../../model/types'
import { useLongPress } from '../longPress'
import { openLink } from '../openLink'

/** Open the row menu for `l` at a viewport point. */
export type RowMenuAt = (l: Link, x: number, y: number) => void

/** The selected text, '' when collapsed. */
const selected = () => {
  const s = getSelection()
  return s && !s.isCollapsed ? s.toString() : ''
}

/** Inside the row's title link or one of its buttons (they handle their own clicks). */
const onControl = (e: MouseEvent) => !!(e.target as Element).closest('a, button')

/**
 * Pointer handlers shared by list rows, tiles and table rows.
 * - `row`: a click selects the row (the detail pane shows it) and never opens; a double click opens.
 *   A right click or a touch long-press selects it and opens its menu.
 * - `title`: for the TitleLink. A click selects and opens the link in a new tab (never after a long-press
 *   or after dragging out text in this press). Ctrl/Cmd/Shift and middle clicks are left to the browser,
 *   which opens the safe href in a background tab or a window.
 */
export function useRowPointer(l: Link, select: () => void, menu?: RowMenuAt) {
  const pressed = useRef(false) // a long-press opened the menu: swallow the click that may end it
  const before = useRef('') // the selection when this press began: a leftover (double click) never blocks
  const showMenu = menu && ((x: number, y: number) => (select(), menu(l, x, y)))
  const press = useLongPress(showMenu && ((x, y) => ((pressed.current = true), showMenu(x, y))))
  const row = {
    ...press,
    onPointerDown: (e: PointerEvent) => {
      pressed.current = false
      before.current = selected()
      press.onPointerDown?.(e)
    },
    onClick: () => void (pressed.current || select()),
    onDoubleClick: (e: MouseEvent) => void (onControl(e) || openLink(l.url)),
    onContextMenu: (e: MouseEvent) => {
      if (!showMenu) return
      e.preventDefault()
      e.stopPropagation() // the list's own handler is for the keyboard menu
      showMenu(e.clientX, e.clientY)
    },
  }
  const title = {
    // focus stays on the list or grid (no preventDefault on mousedown: dnd-kit ignores prevented presses)
    onFocus: (e: FocusEvent) => e.currentTarget.closest<HTMLElement>('[role=listbox], [role=grid]')?.focus(),
    onClick: (e: MouseEvent) => {
      e.stopPropagation()
      const text = selected()
      const dragged = !!text && text !== before.current && e.currentTarget.contains(getSelection()!.anchorNode)
      if (pressed.current || dragged || e.detail > 1) return e.preventDefault()
      select()
      if (e.ctrlKey || e.metaKey || e.shiftKey) return // the browser opens the href in the background
      e.preventDefault()
      openLink(l.url)
    },
  }
  return { row, title }
}

/** Launch button handlers: open without selecting (a middle click too), never steal focus from the list or grid. */
export const launch = (url: string) => ({
  onMouseDown: (e: MouseEvent) => e.preventDefault(),
  onClick: (e: MouseEvent) => (e.stopPropagation(), openLink(url)),
  onAuxClick: (e: MouseEvent) => {
    if (e.button !== 1) return
    e.stopPropagation()
    openLink(url)
  },
})
