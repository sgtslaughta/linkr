import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react'
import { useModalStack } from './modalStack'
import { swallowNextClick } from './swallowNextClick'

export const FOCUSABLE = 'button:not(:disabled), [href], input:not(:disabled), select, textarea, summary, [tabindex]:not([tabindex="-1"])'

/** Keep Tab inside `root`: from the last focusable wrap to the first, and back. */
export function wrapTab(e: KeyboardEvent, root: HTMLElement | null) {
  if (e.key !== 'Tab' || !root) return
  // only what Tab can reach: a closed <details>' controls are in the DOM but never the edge
  const all = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)]
  const shown = all.filter((el) => (el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0))
  const els = shown.length ? shown : all // jsdom has no layout
  const edge = e.shiftKey ? els[0] : els[els.length - 1]
  if (document.activeElement === edge || !root.contains(document.activeElement)) {
    e.preventDefault()
    ;(e.shiftKey ? els[els.length - 1] : els[0])?.focus()
  }
}

/**
 * Light dismiss for side panels: a pointer press outside `ref` calls `onOutside`, and its click is swallowed
 * so nothing underneath acts, except in `through` (a selector): there the click acts first, then the panel closes. Presses in toasts, in `keep`
 * (a selector), or while a modal dialog is open over the panel, don't count.
 */
export function useLightDismiss(ref: RefObject<HTMLElement | null>, onOutside: () => void, enabled = true, keep?: string, through?: string) {
  const latest = useRef(onOutside)
  useEffect(() => {
    latest.current = onOutside
  })
  useEffect(() => {
    if (!enabled) return
    const down = (e: PointerEvent) => {
      const el = ref.current
      const t = e.target as Element | null
      if (!el || !t || el.contains(t) || t.closest?.('.toasts') || (keep && t.closest?.(keep))) return
      if (useModalStack.getState().stack.some((d) => !el.contains(d))) return
      const zone = through ? t.closest?.(through) : null
      if (zone) {
        // Close only once the click has done its own job (document bubble runs after React's root handlers):
        // closing now would reflow the app under the pointer and the click would miss its button. Only a click
        // on the pressed control counts; a cancelled or dragged-off press leaves the panel open.
        pressed = t.closest?.('button, a, input, select, label, [role=button]') ?? zone
        return
      }
      swallowNextClick()
      latest.current()
    }
    let pressed: Element | null = null
    const after = (e: MouseEvent) => {
      const p = pressed
      pressed = null
      if (p && e.target instanceof Node && p.contains(e.target)) latest.current()
    }
    const cancel = () => void (pressed = null)
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('click', after)
    document.addEventListener('pointercancel', cancel, true)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('click', after)
      document.removeEventListener('pointercancel', cancel, true)
    }
  }, [ref, enabled, keep, through])
}
