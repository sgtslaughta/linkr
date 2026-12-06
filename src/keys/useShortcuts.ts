import { useEffect, useRef } from 'react'
import { useLibrary } from '../store/library'
import { isDragging } from '../ui/Dnd'
import { ACTIONS, isMac, matchesCombo, resolveShortcuts, type Action } from './keymap'

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || !!t.closest('[contenteditable]:not([contenteditable="false"])') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

// Enter only opens the selected link when the list (or nothing) has focus; otherwise it activates the focused control.
const listOrBody = (t: EventTarget | null) =>
  t === document.body || (t instanceof HTMLElement && t.getAttribute('role') === 'listbox')

export function useShortcuts(handlers: Partial<Record<Action, () => void>>): void {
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
      const inField = typing(e.target)
      for (const a of ACTIONS) {
        const fn = ref.current[a]
        if (!fn || (inField && a !== 'palette') || !matchesCombo(e, map[a], mac)) continue
        if (e.repeat && a === 'openGroup') return
        if (a === 'open' && !listOrBody(e.target)) return
        e.preventDefault()
        fn()
        return
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [overrides])
}
