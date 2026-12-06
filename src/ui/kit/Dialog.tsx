import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { pushModal } from './modalStack'

interface DialogProps {
  open: boolean
  title: string
  onClose(): void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  /** Extra class on the <dialog>, for surfaces with their own layout (e.g. the palette). */
  className?: string
  /** Keep the heading for screen readers only (the dialog's own content says what it is). */
  hideTitle?: boolean
  /** Where focus goes on close when the opener is gone or was never focused. Defaults to the list, then <main>. */
  fallbackFocus?: () => HTMLElement | null
}

const FOCUSABLE = 'button:not(:disabled), [href], input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])'
const defaultFallback = () => document.querySelector<HTMLElement>('[role=listbox]') ?? document.querySelector<HTMLElement>('main')

/**
 * Modal dialog on native <dialog>.showModal(): the page behind is inert, Esc closes, Tab wraps,
 * focus returns to the opener. `aria-modal` pauses the Shell's global shortcuts.
 */
export function Dialog({ open, ...rest }: DialogProps) {
  return open ? <ModalDialog {...rest} /> : null
}

function ModalDialog({ title, onClose, children, footer, wide, className, hideTitle, fallbackFocus = defaultFallback }: Omit<DialogProps, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null)
  const unmounting = useRef(false)
  const id = useId()
  // Latest props without re-running the mount effect.
  const latest = useRef({ onClose, fallbackFocus })
  useEffect(() => void (latest.current = { onClose, fallbackFocus }))

  useEffect(() => {
    const dlg = ref.current
    if (!dlg) return
    unmounting.current = false
    const opener = document.activeElement as HTMLElement | null
    if (!dlg.open) dlg.showModal()
    const pop = pushModal(dlg)
    const first =
      dlg.querySelector<HTMLElement>('[autofocus]') ??
      dlg.querySelector<HTMLElement>(`.modal-b :is(${FOCUSABLE}), .modal-f :is(${FOCUSABLE})`) ??
      dlg.querySelector<HTMLElement>(FOCUSABLE)
    first?.focus()
    return () => {
      unmounting.current = true
      pop()
      if (dlg.open) dlg.close()
      const back = opener && opener !== document.body && opener.isConnected ? opener : latest.current.fallbackFocus()
      back?.focus()
    }
  }, [])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault() // also suppresses the native cancel, so onClose runs once
      e.stopPropagation()
      onClose()
    } else if (e.key === 'Tab') {
      // showModal() lets Tab leave for the browser chrome; keep it in the dialog instead.
      const els = [...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])]
      const edge = e.shiftKey ? els[0] : els[els.length - 1]
      if (document.activeElement === edge) {
        e.preventDefault()
        ;(e.shiftKey ? els[els.length - 1] : els[0])?.focus()
      }
    }
  }

  return (
    <dialog
      ref={ref}
      className={['modal', wide && 'wide', className].filter(Boolean).join(' ')}
      aria-modal="true"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // Closed natively (e.g. <form method="dialog">) while React still has it open. The event is async:
      // ignore it when we are unmounting or the dialog was reopened since (StrictMode remount).
      onClose={(e) => unmounting.current || e.currentTarget.open || onClose()}
      onKeyDown={onKeyDown}
    >
      <div className="modal-h">
        <h2 id={id} className={hideTitle ? 'sr-only' : undefined}>{title}</h2>
        <button type="button" className="btn icon" onClick={onClose} aria-label="Close" title="Close (Esc)">
          <X size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      <div className="modal-b">{children}</div>
      {footer && <div className="modal-f">{footer}</div>}
    </dialog>
  )
}
