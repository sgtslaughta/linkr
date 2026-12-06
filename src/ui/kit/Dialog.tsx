import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface DialogProps {
  open: boolean
  title: string
  onClose(): void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}

const FOCUSABLE = 'button:not(:disabled), [href], input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * Modal dialog on native <dialog>.showModal(): the page behind is inert, Esc closes,
 * focus returns to the opener. `aria-modal` pauses the Shell's global shortcuts.
 */
export function Dialog({ open, title, onClose, children, footer, wide }: DialogProps) {
  if (!open) return null
  return (
    <ModalDialog title={title} onClose={onClose} footer={footer} wide={wide}>
      {children}
    </ModalDialog>
  )
}

function ModalDialog({ title, onClose, children, footer, wide }: Omit<DialogProps, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()

  useEffect(() => {
    const dlg = ref.current
    if (!dlg) return
    const back = document.activeElement as HTMLElement | null
    if (!dlg.open) dlg.showModal()
    const first =
      dlg.querySelector<HTMLElement>('[autofocus]') ??
      dlg.querySelector<HTMLElement>(`.modal-b :is(${FOCUSABLE}), .modal-f :is(${FOCUSABLE})`) ??
      dlg.querySelector<HTMLElement>(FOCUSABLE)
    first?.focus()
    return () => {
      if (dlg.open) dlg.close()
      if (back?.isConnected) back.focus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className={wide ? 'modal wide' : 'modal'}
      aria-modal="true"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault() // also suppresses the native cancel, so onClose runs once
        e.stopPropagation()
        onClose()
      }}
    >
      <div className="modal-h">
        <h2 id={id}>{title}</h2>
        <button type="button" className="btn icon" onClick={onClose} aria-label="Close" title="Close (Esc)">
          <X size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      <div className="modal-b">{children}</div>
      {footer && <div className="modal-f">{footer}</div>}
    </dialog>
  )
}
