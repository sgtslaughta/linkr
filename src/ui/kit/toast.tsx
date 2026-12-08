import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert, X } from 'lucide-react'
import { useModalStack } from './modalStack'
import { useShortcutHint } from '../../keys/useShortcutHint'
import { KIND_COLOR, dismiss, sticky, useToasts, type ToastAction, type ToastItem } from './toastStore'
import { Tooltip } from '../tooltip/Tooltip'

export { toast, useToasts } from './toastStore'
export type { ToastAction, ToastKind } from './toastStore'

const TOAST_MS = 6000
/** Stack gap when fanned out, px. */
const GAP = 8
/** A horizontal swipe past this dismisses, px. */
const SWIPE = 80
const ICON = { success: CircleCheck, error: CircleAlert, info: Info, warn: TriangleAlert, loading: LoaderCircle }

function usePageHidden() {
  const [hidden, setHidden] = useState(() => document.hidden)
  useEffect(() => {
    const on = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return hidden
}

/**
 * Toasts plus messages-only live logs (polite; errors assertive), so buttons are never read out
 * and old toasts aren't re-announced. Portals into the topmost open modal <dialog>, else <body>:
 * the top layer would otherwise hide them. Newest in front; the rest tuck behind and fan out
 * while the stack is hovered or holds focus (timers pause then, and while the page is hidden).
 */
export function Toaster() {
  const items = useToasts((s) => s.items)
  const host = useModalStack((s) => s.stack.at(-1)) ?? document.body
  const depth = useModalStack((s) => s.stack.length)
  // One host for the Toaster's life, moved between hosts: a new portal target would remount
  // every toast (timers restart, hover/focus lost).
  const [box] = useState(() => Object.assign(document.createElement('div'), { className: 'toast-host' }))
  useLayoutEffect(() => {
    host.appendChild(box)
  }, [host, box])
  useLayoutEffect(() => () => box.remove(), [box])

  const stack = useRef<HTMLDivElement>(null)
  const before = useRef<HTMLElement | null>(null)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const pageHidden = usePageHidden()
  const expanded = hovered || focused
  const shown = items.filter((t) => t.depth >= depth).reverse() // newest first

  // Removing a focused toast fires no blur: catch focus that vanished with it.
  useLayoutEffect(() => {
    if (focused && !stack.current?.contains(document.activeElement)) setFocused(false)
  }, [items, focused])

  // Fanned-out offsets need real heights; tucked toasts are clamped to the front one's height.
  useLayoutEffect(() => {
    const el = stack.current
    if (!el) return
    const measure = () => {
      const nodes = [...el.querySelectorAll<HTMLElement>(':scope > .toast:not([hidden])')]
      const hs = nodes.map((n) => n.scrollHeight + n.offsetHeight - n.clientHeight)
      let y = 0
      nodes.forEach((n, i) => {
        n.style.setProperty('--y', `${y}px`)
        y += hs[i] + GAP
      })
      el.style.setProperty('--front-h', `${hs[0] ?? 0}px`)
      el.style.setProperty('--open-h', `${Math.max(0, y - GAP)}px`)
      el.style.setProperty('--n', String(nodes.length))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  })

  const close = (id: number) => {
    const inside = stack.current?.contains(document.activeElement)
    dismiss(id)
    if (!inside) return
    setFocused(false)
    if (before.current?.isConnected) before.current.focus()
  }

  const log = (errors: boolean) =>
    items
      .filter((t) => (t.kind === 'error') === errors)
      .map((t) => (
        <p key={t.id} id={`toast-${t.id}`}>
          {t.message}
        </p>
      ))

  return createPortal(
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="false" aria-relevant="additions text" aria-label="Notifications">
        {log(false)}
      </div>
      <div className="sr-only" role="log" aria-live="assertive" aria-atomic="false" aria-relevant="additions text" aria-label="Errors">
        {log(true)}
      </div>
      <div
        ref={stack}
        className="toasts"
        data-expanded={expanded}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={(e) => {
          if (!focused && e.relatedTarget instanceof HTMLElement && !e.currentTarget.contains(e.relatedTarget)) before.current = e.relatedTarget
          setFocused(true)
        }}
        onBlur={(e) => e.currentTarget.contains(e.relatedTarget) || setFocused(false)}
      >
        {[...items].reverse().map((t) => (
          <Toast key={t.id} item={t} index={shown.indexOf(t)} paused={expanded || pageHidden} onClose={() => close(t.id)} />
        ))}
      </div>
    </>,
    box,
  )
}

interface ToastProps {
  item: ToastItem
  /** Place in the stack, 0 = front; -1 = raised behind the open modal, so it stays hidden. */
  index: number
  paused: boolean
  onClose(): void
}

/** Info/success dismiss after 6 s unless paused; the timer restarts at full length when it resumes or the toast updates. */
function Toast({ item, index, paused, onClose }: ToastProps) {
  const undoKey = useShortcutHint('undo')
  const actionTitle = (a: ToastAction) => a.title ?? (a.label === 'Undo' ? `Undo this change (${undoKey})` : a.label)
  const swipe = useRef<{ x: number; dx: number } | null>(null)
  const Icon = ICON[item.kind]

  useEffect(() => {
    if (paused || item.persist || sticky(item.kind)) return
    const t = setTimeout(() => dismiss(item.id), TOAST_MS)
    return () => clearTimeout(t)
  }, [paused, item.id, item.kind, item.message, item.persist])

  const drag = (el: HTMLElement, dx: number | null) => {
    el.style.translate = dx == null ? '' : `${dx}px 0`
    el.style.opacity = dx == null ? '' : String(Math.max(0.2, 1 - Math.abs(dx) / (SWIPE * 2)))
    el.dataset.swiping = String(dx != null)
  }

  return (
    <div
      className="toast"
      data-kind={item.kind}
      data-behind={index > 0 || undefined}
      hidden={index < 0}
      style={{ '--i': index, '--kind': KIND_COLOR[item.kind] } as CSSProperties}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault() // also keeps an open dialog from cancelling
        e.stopPropagation()
        onClose()
      }}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' || (e.target as Element).closest('button')) return
        swipe.current = { x: e.clientX, dx: 0 }
        e.currentTarget.setPointerCapture?.(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (!swipe.current) return
        swipe.current.dx = e.clientX - swipe.current.x
        drag(e.currentTarget, swipe.current.dx)
      }}
      onPointerUp={(e) => {
        const s = swipe.current
        swipe.current = null
        drag(e.currentTarget, null)
        if (s && Math.abs(s.dx) > SWIPE) onClose()
      }}
      onPointerCancel={(e) => {
        swipe.current = null
        drag(e.currentTarget, null)
      }}
    >
      <Icon className="toast-i" size={16} strokeWidth={1.75} aria-hidden />
      <span className="toast-m" aria-hidden>
        {item.message}
      </span>
      {item.action && (
        <Tooltip label={actionTitle(item.action)}>
          <button
            type="button"
            className="btn"
            aria-describedby={`toast-${item.id}`}
            onClick={() => {
              onClose()
              item.action?.run()
            }}
          >
            {item.action.label}
          </button>
        </Tooltip>
      )}
      <Tooltip label="Dismiss this message">
        <button type="button" className="btn icon" aria-label="Dismiss" aria-describedby={`toast-${item.id}`} onClick={onClose}>
          <X size={14} strokeWidth={1.5} aria-hidden />
        </button>
      </Tooltip>
    </div>
  )
}
