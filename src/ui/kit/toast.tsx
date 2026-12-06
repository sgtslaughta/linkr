import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { X } from 'lucide-react'
import { useModalStack } from './modalStack'
import { useShortcutHint } from '../../keys/useShortcutHint'

interface ToastAction {
  label: string
  run(): void
  /** Tooltip; defaults to the label (Undo also names its shortcut). */
  title?: string
}
interface ToastItem {
  id: number
  message: string
  action?: ToastAction
  /** Open modals when raised: toasts from behind a modal stay hidden until it closes. */
  depth: number
}

const TOAST_MS = 6000
const MAX = 3
let seq = 0

export const useToasts = create<{ items: ToastItem[] }>(() => ({ items: [] }))

const dismiss = (id: number) => useToasts.setState((s) => ({ items: s.items.filter((t) => t.id !== id) }))

/** Show a short notice with an optional action (e.g. Undo). Auto-dismisses after 6 s. */
export function toast(message: string, action?: ToastAction) {
  const item = { id: ++seq, message, action, depth: useModalStack.getState().stack.length }
  useToasts.setState((s) => ({ items: [...s.items, item].slice(-MAX) }))
}

/**
 * Toasts plus a messages-only live log, so buttons are never read out and old toasts aren't re-announced.
 * Portals into the topmost open modal <dialog>, else <body>: the top layer would otherwise hide them.
 */
export function Toaster() {
  const items = useToasts((s) => s.items)
  const host = useModalStack((s) => s.stack.at(-1)) ?? document.body
  const depth = useModalStack((s) => s.stack.length)
  // One container for the Toaster's life, moved between hosts: a new portal target would remount
  // every toast (timers restart, hover/focus lost).
  const [box] = useState(() => Object.assign(document.createElement('div'), { className: 'toasts' }))
  useLayoutEffect(() => void host.appendChild(box), [host, box])
  useLayoutEffect(() => () => box.remove(), [box])
  return createPortal(
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="false" aria-relevant="additions text" aria-label="Notifications">
        {items.map((t) => (
          <p key={t.id} id={`toast-${t.id}`}>
            {t.message}
          </p>
        ))}
      </div>
      {items.map((t) => (
        <Toast key={t.id} item={t} hidden={t.depth < depth} />
      ))}
    </>,
    box,
  )
}


/** Hidden: raised behind the open modal, it stays out of the modal's way. Hover or focus inside pauses the timer; when both end it restarts at the full duration. */
function Toast({ item, hidden }: { item: ToastItem; hidden: boolean }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const before = useRef<HTMLElement | null>(null)
  const undoKey = useShortcutHint('undo')
  const actionTitle = (a: ToastAction) => a.title ?? (a.label === 'Undo' ? `Undo this change (${undoKey})` : a.label)

  useEffect(() => {
    if (hovered || focused) return
    const t = setTimeout(() => dismiss(item.id), TOAST_MS)
    return () => clearTimeout(t)
  }, [hovered, focused, item.id])

  // Removing the focused toast would drop focus to <body>: hand it back to where it came from.
  const close = () => {
    const back = focused && before.current?.isConnected ? before.current : null
    dismiss(item.id)
    back?.focus()
  }

  return (
    <div
      className="toast"
      hidden={hidden}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={(e) => {
        if (!focused && e.relatedTarget instanceof HTMLElement && !e.currentTarget.contains(e.relatedTarget)) before.current = e.relatedTarget
        setFocused(true)
      }}
      onBlur={(e) => e.currentTarget.contains(e.relatedTarget) || setFocused(false)}
    >
      <span className="toast-m" aria-hidden>
        {item.message}
      </span>
      {item.action && (
        <button
          type="button"
          className="btn"
          aria-describedby={`toast-${item.id}`}
          title={actionTitle(item.action)}
          onClick={() => {
            close()
            item.action?.run()
          }}
        >
          {item.action.label}
        </button>
      )}
      <button type="button" className="btn icon" aria-label="Dismiss" aria-describedby={`toast-${item.id}`} title="Dismiss this message" onClick={close}>
        <X size={14} strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  )
}
