import { useEffect, useRef } from 'react'
import { useLibrary } from '../store/library'
import { isDragging } from '../ui/Dnd'
import { isTextTarget, listOrBody } from '../ui/dom'
import { ACTIONS, isMac, matchesCombo, resolveShortcuts, type Action } from './keymap'


/** A handler returns false when it does not apply here: the key then keeps its default. */
export type ShortcutHandler = (e: KeyboardEvent) => void | boolean

// Typing fields keep their keys, except these (Save must beat the browser's Save Page dialog).
const IN_FIELD: Action[] = ['palette', 'save']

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
      if (e.isComposing) return // IME composition
      if (document.querySelector('[aria-modal="true"]') || isDragging()) return // a modal or a drag owns the keyboard
      const inField = isTextTarget(e.target)
      for (const a of ACTIONS) {
        const fn = ref.current[a]
        if (!fn || (inField && !IN_FIELD.includes(a)) || !matchesCombo(e, map[a], mac)) continue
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
