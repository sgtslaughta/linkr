import { useEffect, useSyncExternalStore } from 'react'

/** Below this the nav is a drawer over the list (layout.css); a hidden sidebar is one at every width (slots.css). */
export const DRAWER = '(max-width: 767px)'
const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]'

/** The drawer's tab stops in order: enabled, in the tab order, laid out. */
const stops = (nav: HTMLElement) =>
  [...nav.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (e) => e.tabIndex >= 0 && !(e as HTMLButtonElement).disabled && !e.closest('[hidden], [aria-hidden="true"]'),
  )

const narrowNow = () => !!window.matchMedia?.(DRAWER).matches
function onResize(cb: () => void) {
  const m = window.matchMedia?.(DRAWER)
  m?.addEventListener('change', cb)
  return () => m?.removeEventListener('change', cb)
}

/**
 * The open nav as a modal drawer (P1-050): a dialog (role, aria-modal) over an inert shell, so neither Tab nor
 * a screen reader's cursor reaches the page behind it. Focus moves to its current item, Tab and Shift+Tab cycle
 * inside it, and one Esc closes it; on close focus goes back to the toggle unless the close moved it on (a
 * picked group hands it to the list). Menus and dialogs above it keep their own Esc.
 * `always`: a modal drawer at every width (sidebar hidden); otherwise only below the DRAWER breakpoint,
 * followed live as the window crosses it.
 */
export function useDrawer(open: boolean, always: boolean, close: () => void) {
  const narrow = useSyncExternalStore(onResize, narrowNow, () => false)
  const modal = open && (always || narrow)
  useEffect(() => {
    if (!modal) return
    const nav = document.getElementById('nav')
    const shell = nav?.parentElement
    // the tour opens the drawer for its nav step and keeps focus on its own card: no modal state then
    if (!nav || !shell || document.querySelector('[data-tour-card]')) return
    const toggle = () => document.querySelector<HTMLElement>('.top .menu')
    // everything beside the drawer (and its scrim) goes inert; what was inert already stays as it was
    const behind = [...shell.children].filter((e) => e !== nav && !e.classList.contains('scrim') && !e.hasAttribute('inert'))
    for (const e of behind) e.setAttribute('inert', '')
    nav.setAttribute('role', 'dialog')
    nav.setAttribute('aria-modal', 'true')
    // the tree's roving stop (the current group), else the first control
    ;(nav.querySelector<HTMLElement>('[role=treeitem][tabindex="0"]') ?? stops(nav)[0])?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role=menu], [aria-modal="true"]:not(#nav)')) return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        ;(document.activeElement as HTMLElement | null)?.blur?.() // wherever focus was, Esc returns it to the toggle
        close()
        return
      }
      if (e.key !== 'Tab') return
      e.preventDefault() // never out of the drawer, even with nothing to land on
      const list = stops(nav)
      if (!list.length) return
      const at = list.indexOf(document.activeElement as HTMLElement)
      const next = e.shiftKey ? (at <= 0 ? list.length - 1 : at - 1) : at < 0 || at === list.length - 1 ? 0 : at + 1
      list[next].focus()
    }
    // capture: ahead of the search field's own Esc and the shell keys
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      for (const e of behind) e.removeAttribute('inert')
      nav.removeAttribute('role')
      nav.removeAttribute('aria-modal')
      // focus left in the closing drawer (or nowhere) returns to the toggle; a pick moves it on afterwards
      const a = document.activeElement
      if (!a || a === document.body || nav.contains(a)) toggle()?.focus()
    }
  }, [modal, close])
}
