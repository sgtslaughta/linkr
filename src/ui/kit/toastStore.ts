import { create } from 'zustand'
import { useModalStack } from './modalStack'

export type ToastKind = 'success' | 'error' | 'info' | 'loading'
export interface ToastAction {
  label: string
  run(): void
  /** Tooltip; defaults to the label (Undo also names its shortcut). */
  title?: string
}
export interface ToastItem {
  id: number
  kind: ToastKind
  message: string
  action?: ToastAction
  /** Open modals when raised: toasts from behind a modal stay hidden until it closes. */
  depth: number
}

/** Icon colour per kind; each >= 3:1 on every built-in ground (toastContrast.test). */
export const KIND_COLOR: Record<ToastKind, string> = {
  success: 'var(--toast-ok)',
  error: 'var(--bad-fg)',
  info: 'var(--fg-2)',
  loading: 'var(--fg-2)',
}
/** Errors and pending work stay until dismissed or settled. */
export const sticky = (k: ToastKind) => k === 'error' || k === 'loading'

export const MAX = 3
let seq = 0

export const useToasts = create<{ items: ToastItem[] }>(() => ({ items: [] }))

export const dismiss = (id: number) => useToasts.setState((s) => ({ items: s.items.filter((t) => t.id !== id) }))

/** Raise a toast, or update toast `id` in place (re-raised if it was dismissed meanwhile). */
function show(kind: ToastKind, message: string, action?: ToastAction, id = ++seq): number {
  useToasts.setState((s) => {
    const items = s.items.some((t) => t.id === id)
      ? s.items.map((t) => (t.id === id ? { ...t, kind, message, action } : t))
      : [...s.items, { id, kind, message, action, depth: useModalStack.getState().stack.length }]
    // Over the cap: drop the oldest non-sticky toast, else the oldest of all.
    while (items.length > MAX) {
      const i = items.findIndex((t) => !sticky(t.kind))
      items.splice(i < 0 ? 0 : i, 1)
    }
    return { items }
  })
  return id
}

type Text<T> = string | ((v: T) => string)
const text = <T,>(t: Text<T>, v: T) => (typeof t === 'function' ? t(v) : t)

/**
 * Show a short notice with an optional action (e.g. Undo). Plain toast() is info.
 * Info and success auto-dismiss after 6 s; error and loading stay. Returns the toast id.
 */
export const toast = Object.assign((message: string, action?: ToastAction) => show('info', message, action), {
  info: (message: string, action?: ToastAction) => show('info', message, action),
  success: (message: string, action?: ToastAction) => show('success', message, action),
  error: (message: string, action?: ToastAction) => show('error', message, action),
  loading: (message: string) => show('loading', message),
  dismiss,
  /** One toast that goes loading -> success/error in place. Returns `p` itself. */
  promise<T>(p: Promise<T>, o: { loading: string; success: Text<T>; error: Text<unknown> }): Promise<T> {
    const id = show('loading', o.loading)
    p.then(
      (v) => void show('success', text(o.success, v), undefined, id),
      (e: unknown) => void show('error', text(o.error, e), undefined, id),
    )
    return p
  },
})
