import { useRef, type FocusEvent, type MouseEvent, type PointerEvent } from 'react'
import type { Link } from '../../model/types'
import { useLongPress } from '../longPress'
import { showDetails } from '../sheetState'
import { openLink } from '../openLink'
import { useLibrary } from '../../store/library'
import { selection, useSelection } from '../selection/store'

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
 * - `row`: a click selects the row (the detail pane shows it, the multi-selection clears) and never opens
 *   the link (under 1100px a touch or pen tap also opens the details sheet; a mouse click does not);
 *   a double click opens. Ctrl/Cmd+click toggles it in the multi-selection, Shift+click selects the range.
 *   A right click opens its menu; a touch long-press starts the multi-selection (taps then toggle), and
 *   once selecting, opens the menu.
 * - `title`: for the TitleLink. It opens, so it leaves the multi-selection as it is (only a plain body
 *   click clears it). A click selects and opens the link in a new tab (never after a long-press
 *   or after dragging out text in this press). Ctrl/Cmd/Shift and middle clicks are left to the browser,
 *   which opens the safe href in a background tab or a window.
 */
export function useRowPointer(l: Link, select: () => void, menu?: RowMenuAt) {
  const pressed = useRef(false) // a long-press opened the menu: swallow the click that may end it
  const before = useRef('') // the selection when this press began: a leftover (double click) never blocks
  const touch = useRef(false)
  const tapped = useRef(false) // touch or pen: a mouse click only selects (double click opens, i shows details)
  const showMenu = menu && ((x: number, y: number) => (select(), menu(l, x, y)))
  /** `seed`: an empty multi-selection first takes the shown link (a Ctrl+click adds to it; a long-press starts fresh). */
  const multi = (mode: 'toggle' | 'range', seed = true) => {
    if (mode === 'toggle') selection.toggle(l.id, seed ? useLibrary.getState().selection.linkId : null)
    else selection.range(l.id)
    select()
  }
  const press = useLongPress((x, y) => {
    pressed.current = true
    if (showMenu && useSelection.getState().ids.size) showMenu(x, y)
    else multi('toggle', false)
  })
  const row = {
    ...press,
    onPointerDown: (e: PointerEvent) => {
      pressed.current = false
      touch.current = e.pointerType === 'touch'
      tapped.current = e.pointerType === 'touch' || e.pointerType === 'pen'
      before.current = selected()
      press.onPointerDown?.(e)
    },
    // Shift+click would drag out text
    onMouseDown: (e: MouseEvent) => void (e.shiftKey && !onControl(e) && e.preventDefault()),
    onClick: (e: MouseEvent) => {
      if (pressed.current) return
      if (e.ctrlKey || e.metaKey) return multi('toggle')
      if (e.shiftKey) return multi('range')
      if (touch.current && useSelection.getState().ids.size) return multi('toggle')
      selection.clear()
      select()
      if (tapped.current && !onControl(e)) showDetails() // no detail pane on narrow screens: a tap opens the sheet
    },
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
