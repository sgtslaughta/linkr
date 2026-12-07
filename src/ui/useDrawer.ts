import { useEffect } from 'react'

/** Below this the nav is a drawer over the list (layout.css); a hidden sidebar is one at every width (slots.css). */
export const DRAWER = '(max-width: 767px)'
const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]'

/** The drawer's tab stops in order: enabled, in the tab order, laid out. */
const stops = (nav: HTMLElement) =>
  [...nav.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (e) => e.tabIndex >= 0 && !(e as HTMLButtonElement).disabled && !e.closest('[hidden], [aria-hidden="true"]'),
  )

/**
 * The open nav as a modal drawer (P1-050): focus moves to its first item, Tab and Shift+Tab cycle inside it,
 * and one Esc closes it and hands focus back to the toggle. Menus and dialogs above it keep their own Esc.
 * `always`: a modal drawer at every width (sidebar hidden); otherwise only below the DRAWER breakpoint.
 */
export function useDrawer(open: boolean, always: boolean, close: () => void) {
  useEffect(() => {
    if (!open || !(always || window.matchMedia?.(DRAWER).matches)) return
    const nav = document.getElementById('nav')
    if (!nav) return
    // the tree's roving stop (the current group), else the first control
    ;(nav.querySelector<HTMLElement>('[role=treeitem][tabindex="0"]') ?? stops(nav)[0])?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role=menu], [aria-modal="true"]')) return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        close()
        document.querySelector<HTMLElement>('.top .menu')?.focus()
        return
      }
      if (e.key !== 'Tab') return
      const list = stops(nav)
      if (!list.length) return
      const at = list.indexOf(document.activeElement as HTMLElement)
      const next = e.shiftKey ? (at <= 0 ? list.length - 1 : at - 1) : at < 0 || at === list.length - 1 ? 0 : at + 1
      e.preventDefault()
      list[next].focus()
    }
    // capture: ahead of the search field's own Esc and the shell keys
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [open, always, close])
}
