import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { formatCombo, isMac, resolveShortcuts, type Action } from '../keys/keymap'
import { useLibrary } from '../store/library'
import { ContextMenu } from './kit/ContextMenu'
import type { MenuItem } from './kit/Menu'
import { swallowNextClick } from './kit/swallowNextClick'

/** The keymap's current key for an action (rebindable), as the platform writes it; undefined when unbound. */
export function useKeyHint() {
  const map = resolveShortcuts(useLibrary((s) => s.collection.settings.shortcuts) ?? {})
  return (a: Action) => (map[a].trim() ? formatCombo(map[a], isMac()) : undefined)
}

/** A row's menu: its accessible name and items. */
export interface NavMenuSpec {
  label: string
  items: MenuItem[]
}

const LONG_PRESS_MS = 500
const rowOf = (t: EventTarget) => (t instanceof Element ? t.closest<HTMLElement>('.nav-item') : null)

/**
 * The context menu for nav rows (`.nav-item`) inside the element the handlers go on: right click, touch
 * long-press, the Menu key or Shift+F10. Left click is left alone. Esc or a choice puts focus back on the row.
 * `resolve` builds the row's menu, or null for none.
 */
export function useNavMenu(resolve: (row: HTMLElement) => NavMenuSpec | null) {
  const [menu, setMenu] = useState<(NavMenuSpec & { x: number; y: number }) | null>(null)
  const owner = useRef<HTMLElement | null>(null) // the row the open menu is for
  const pressed = useRef<HTMLElement | null>(null) // the row under a touch press
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  const show = (row: HTMLElement | null, x: number, y: number) => {
    const spec = row && resolve(row)
    if (!spec) return false
    owner.current = row
    setMenu({ ...spec, x, y })
    return true
  }
  const stop = () => {
    clearTimeout(timer.current)
    timer.current = 0
    pressed.current = null
  }
  // a long-press menu: the click that ends the press must not pick the row
  const fromTouch = (x: number, y: number) => {
    const row = pressed.current
    stop()
    if (show(row, x, y)) swallowNextClick()
  }
  const onClose = useCallback((refocus: boolean) => {
    setMenu(null)
    if (refocus && owner.current?.isConnected) owner.current.focus()
  }, [])

  const handlers = {
    onPointerDown: (e: PointerEvent) => {
      stop()
      if (e.pointerType !== 'touch' || !rowOf(e.target)) return
      pressed.current = rowOf(e.target)
      const { clientX: x, clientY: y } = e
      timer.current = window.setTimeout(() => fromTouch(x, y), LONG_PRESS_MS)
    },
    onPointerUp: stop,
    onPointerCancel: stop, // the press turned into a scroll
    onContextMenu: (e: MouseEvent) => {
      const row = rowOf(e.target)
      if (!row) return
      e.preventDefault()
      // a touch browser that fires its own long-press contextmenu: same as the timer
      if (pressed.current) fromTouch(e.clientX, e.clientY)
      else show(row, e.clientX, e.clientY)
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return
      const row = rowOf(e.target)
      if (row !== e.target) return
      e.preventDefault()
      const r = row.getBoundingClientRect()
      show(row, r.left + 24, r.bottom)
    },
  }
  const el = menu && <ContextMenu label={menu.label} items={menu.items} x={menu.x} y={menu.y} onClose={onClose} />
  return { handlers, el }
}
