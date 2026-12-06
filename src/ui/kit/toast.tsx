import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { X } from 'lucide-react'

interface ToastAction {
  label: string
  run(): void
}
interface ToastItem {
  id: number
  message: string
  action?: ToastAction
}

const TOAST_MS = 6000
const MAX = 3
let seq = 0

export const useToasts = create<{ items: ToastItem[] }>(() => ({ items: [] }))

const dismiss = (id: number) => useToasts.setState((s) => ({ items: s.items.filter((t) => t.id !== id) }))

/** Show a short notice with an optional action (e.g. Undo). Auto-dismisses after 6 s. */
export function toast(message: string, action?: ToastAction) {
  const item = { id: ++seq, message, action }
  useToasts.setState((s) => ({ items: [...s.items, item].slice(-MAX) }))
}

/** One polite live region for every toast. Mount once, outside any inert area. */
export function Toaster() {
  const items = useToasts((s) => s.items)
  return (
    <div className="toasts" role="status" aria-live="polite" aria-label="Notifications">
      {items.map((t) => (
        <Toast key={t.id} item={t} />
      ))}
    </div>
  )
}

/** Hover or focus inside pauses the timer; leaving restarts the full duration. */
function Toast({ item }: { item: ToastItem }) {
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused) return
    const t = setTimeout(() => dismiss(item.id), TOAST_MS)
    return () => clearTimeout(t)
  }, [paused, item.id])

  return (
    <div
      className="toast"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => e.currentTarget.contains(e.relatedTarget) || setPaused(false)}
    >
      <span className="toast-m">{item.message}</span>
      {item.action && (
        <button
          type="button"
          className="btn"
          title={`${item.action.label} and dismiss this message`}
          onClick={() => {
            dismiss(item.id)
            item.action?.run()
          }}
        >
          {item.action.label}
        </button>
      )}
      <button type="button" className="btn icon" aria-label="Dismiss" title="Dismiss this message" onClick={() => dismiss(item.id)}>
        <X size={14} strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  )
}
