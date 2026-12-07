import { useEffect, useRef } from 'react'
import { useLibrary } from '../store/library'
import { isDragging } from '../ui/Dnd'
import { inTour, isTextTarget, listOrBody } from '../ui/dom'
import { ACTIONS, IN_FIELD, isMac, matchesCombo, resolveShortcuts, type Action } from './keymap'

/** A handler returns false when it does not apply here: the key then keeps its default. */
export type ShortcutHandler = (e: KeyboardEvent) => void | boolean

// Typing fields keep their keys; IN_FIELD actions still fire there on a command combo (Save must beat
// the browser's Save Page dialog), never on a bare letter the user is typing.
const commandKey = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey || /^F\d{1,2}$/.test(e.key)

export function useShortcuts(handlers: Partial<Record<Action, ShortcutHandler>>): void {
  const overrides = useLibrary((s) => s.collection.settings.shortcuts)
  const ref = useRef(handlers)
  useEffect(() => {
    ref.current = handlers
  })

  useEffect(() => {
    const map = resolveShortcuts(overrides ?? {})
    const mac = isMac()
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || inTour(e.target)) return // IME composition, another handler, or the tour card
      if (document.querySelector('[aria-modal="true"]') || isDragging()) {
        // A modal or a drag owns the keyboard; Save only keeps the browser's Save Page dialog away.
        if (ref.current.save && commandKey(e) && matchesCombo(e, map.save, mac)) e.preventDefault()
        return
      }
      const typing = isTextTarget(e.target)
      for (const a of ACTIONS) {
        const fn = ref.current[a]
        if (!fn || (typing && (!IN_FIELD.includes(a) || !commandKey(e))) || !matchesCombo(e, map[a], mac)) continue
        if (e.repeat && a === 'openGroup') return
        // Enter only opens the selected link from the list; elsewhere it activates the focused control.
        if (a === 'open' && !listOrBody(e.target)) return
        if (fn(e) !== false) e.preventDefault()
        return
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [overrides])
}
