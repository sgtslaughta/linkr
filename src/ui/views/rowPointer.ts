import { useRef, type MouseEvent, type PointerEvent } from 'react'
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

/**
 * Pointer handlers shared by list rows, tiles and table rows. A click selects the row and opens the link
 * in a new tab (once per double click; never after dragging out text in this press: dnd-kit swallows the
 * click that ends a drag); a middle click on the row (not on its buttons) opens it too. A right click or a
 * touch long-press selects the row and opens its menu without opening the link. Compose `onMouseDown`
 * with any drag listener on the same element.
 */
export function useRowPointer(l: Link, select: () => void, menu?: RowMenuAt) {
  const pressed = useRef(false) // a long-press opened the menu: swallow the click that may end it
  const before = useRef('') // the selection when this press began: a leftover (double click) never blocks
  const showMenu = menu && ((x: number, y: number) => (select(), menu(l, x, y)))
  const press = useLongPress(showMenu && ((x, y) => ((pressed.current = true), showMenu(x, y))))
  return {
    ...press,
    onPointerDown: (e: PointerEvent) => {
      pressed.current = false
      before.current = selected()
      press.onPointerDown?.(e)
    },
    onClick: (e: MouseEvent) => {
      const text = selected()
      const dragged = !!text && text !== before.current && e.currentTarget.contains(getSelection()!.anchorNode)
      if (pressed.current || e.detail > 1 || dragged) return
      select()
      openLink(l.url)
    },
    onMouseDown: (e: MouseEvent) => void (e.button === 1 && e.preventDefault()), // no autoscroll on a middle click
    onAuxClick: (e: MouseEvent) => {
      if (e.button !== 1 || (e.target as Element).closest('button')) return // the grip and Move are not the link
      e.preventDefault()
      openLink(l.url)
    },
    onContextMenu: (e: MouseEvent) => {
      if (!showMenu) return
      e.preventDefault()
      e.stopPropagation() // the list's own handler is for the keyboard menu
      showMenu(e.clientX, e.clientY)
    },
  }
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
