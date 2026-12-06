import { useRef, type MouseEvent, type PointerEvent } from 'react'
import type { Link } from '../../model/types'
import { useLongPress } from '../longPress'
import { openLink } from '../openLink'

/** Open the row menu for `l` at a viewport point. */
export type RowMenuAt = (l: Link, x: number, y: number) => void

/**
 * Pointer handlers shared by list rows, tiles and table rows. A click selects the row and opens the link
 * in a new tab (once per double click; never after dragging out text: dnd-kit swallows the click that ends
 * a drag); a middle click opens it too. A right click or a touch long-press selects the row and opens its
 * menu without opening the link. Compose `onMouseDown` with any drag listener on the same element.
 */
export function useRowPointer(l: Link, select: () => void, menu?: RowMenuAt) {
  const pressed = useRef(false) // a long-press opened the menu: swallow the click that may end it
  const showMenu = menu && ((x: number, y: number) => (select(), menu(l, x, y)))
  const press = useLongPress(showMenu && ((x, y) => ((pressed.current = true), showMenu(x, y))))
  return {
    ...press,
    onPointerDown: (e: PointerEvent) => {
      pressed.current = false
      press.onPointerDown?.(e)
    },
    onClick: (e: MouseEvent) => {
      const text = getSelection()
      const dragged = !!text && !text.isCollapsed && e.currentTarget.contains(text.anchorNode)
      if (pressed.current || e.detail > 1 || dragged) return
      select()
      openLink(l.url)
    },
    onMouseDown: (e: MouseEvent) => void (e.button === 1 && e.preventDefault()), // no autoscroll on a middle click
    onAuxClick: (e: MouseEvent) => {
      if (e.button !== 1) return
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

/** Launch button handlers: open without selecting, never steal focus from the list (or the table grid). */
export const launch = (url: string) => ({
  onMouseDown: (e: MouseEvent) => e.preventDefault(),
  onClick: (e: MouseEvent) => (e.stopPropagation(), openLink(url)),
})
