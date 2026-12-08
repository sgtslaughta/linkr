import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { pushModal } from './modalStack'
import { FOCUSABLE, useLightDismiss, wrapTab } from './lightDismiss'
import { Tooltip } from '../tooltip/Tooltip'

interface DialogProps {
  open: boolean
  title: string
  onClose(): void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  /** Extra class on the <dialog>, for surfaces with their own layout (e.g. the palette). */
  className?: string
  /** Shown before the heading, decorative. */
  icon?: ReactNode
  /** Keep the heading for screen readers only (the dialog's own content says what it is). */
  hideTitle?: boolean
  /** Where focus goes on close when the opener is gone or was never focused. Defaults to the list, then <main>. */
  fallbackFocus?: () => HTMLElement | null
  /** A non-blocking side panel (dialog.show()): the app stays usable, a press outside closes it and is swallowed. */
  lightDismiss?: boolean
  /** Where focus goes on open, when the first task control is wrong (e.g. Close on a reference list). */
  initialFocus?: (dlg: HTMLDialogElement) => HTMLElement | null
}
/** Not a first stop: help links and ⋯ menus would pop their tooltip or menu before the user has done anything. */
const SIDE = '.help-link, [aria-haspopup="menu"]'
/** A side panel stays open while these are used (P2-019, Q4): navigation only (search, density, the view
 *  switcher, lens, sort, filters) changes what the app shows around it, the point of a live preview. The top
 *  bar's menus (More, Library) too: the dialogs their items open are modal, in front of the panel. */
export const KEEP_OPEN = '.top .search, .top .density, .top [aria-haspopup="menu"], .top [role=menu], .mh-tools'
/** Other top-bar controls open a form, menu or dialog of their own: the panel closes and the press goes through,
 *  so the new surface opens in front, never under the panel. Esc and Close still close it. */
const CLOSE_THROUGH = '.top'
const typing = (a: Element) => a.matches('input:not([type=radio], [type=checkbox], [type=range]), textarea, select, [contenteditable=true]')
/** Settings' own opener: its gear, or the More button when the bar folds it away. */
const settingsOpener = () => document.querySelector<HTMLElement>('.top button[aria-label="Settings"], .top button[aria-label="More"]')
const defaultFallback = () => document.querySelector<HTMLElement>('.tiles[role=grid], .tiles-lens, .miller-col') ?? document.querySelector<HTMLElement>('main')

/**
 * Modal dialog on native <dialog>.showModal(): the page behind is inert, Esc closes, Tab wraps,
 * focus returns to the opener. `aria-modal` pauses the Shell's global shortcuts.
 */
export function Dialog({ open, ...rest }: DialogProps) {
  return open ? <ModalDialog {...rest} /> : null
}

function ModalDialog({ title, icon, onClose, children, footer, wide, className, hideTitle, fallbackFocus = defaultFallback, lightDismiss, initialFocus }: Omit<DialogProps, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null)
  const unmounting = useRef(false)
  const id = useId()
  // Taken at render: an autoFocus child (Confirm's Cancel) has already moved focus by the time effects run
  const openerAtRender = useRef(document.activeElement as HTMLElement | null)
  // Opened from inside Settings (which this dialog replaced): its controls are gone on close, so go where Settings began
  const fromSettings = useRef(!!openerAtRender.current?.closest('.settings-modal'))
  // Latest props without re-running the mount effect.
  const latest = useRef({ onClose, fallbackFocus, lightDismiss, initialFocus })
  useEffect(() => {
    latest.current = { onClose, fallbackFocus, lightDismiss, initialFocus }
  })

  useEffect(() => {
    const dlg = ref.current
    if (!dlg) return
    unmounting.current = false
    const opener = openerAtRender.current
    const modal = !latest.current.lightDismiss
    if (!dlg.open) {
      if (modal) dlg.showModal()
      else dlg.show()
    }
    const pop = modal ? pushModal(dlg) : () => {}
    const tasks = [...dlg.querySelectorAll<HTMLElement>(`:is(.modal-b, .modal-f) :is(${FOCUSABLE}):not(summary, [data-no-autofocus] *)`)]
    const first =
      latest.current.initialFocus?.(dlg) ??
      dlg.querySelector<HTMLElement>('[autofocus]') ??
      tasks.find((el) => !el.matches(SIDE) && el.tabIndex >= 0) ??
      tasks[0] ??
      dlg.querySelector<HTMLElement>(FOCUSABLE)
    first?.focus()
    return () => {
      unmounting.current = true
      pop()
      if (dlg.open) dlg.close()
      // A side panel left for a kept control (the view switcher): focus stays where the user put it (P2-019).
      const a = document.activeElement
      if (!modal && a && a !== document.body && a.isConnected && !dlg.contains(a)) return
      const back = opener && opener !== document.body && opener.isConnected ? opener : ((fromSettings.current && settingsOpener()) || latest.current.fallbackFocus())
      back?.focus()
    }
  }, [])
  useLightDismiss(ref, () => latest.current.onClose(), !!lightDismiss, KEEP_OPEN, CLOSE_THROUGH)
  useEffect(() => {
    if (!lightDismiss) return
    // Non-modal: no native cancel, so Esc with focus dropped to <body> (a press on plain panel text), or left on a
    // kept control (the view switcher just used), still closes. Text fields keep their own Esc.
    const esc = (e: globalThis.KeyboardEvent) => {
      const a = document.activeElement
      const out = !a || a === document.body || (!!a.closest(KEEP_OPEN) && !typing(a))
      if (e.key === 'Escape' && !e.defaultPrevented && out) latest.current.onClose()
    }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [lightDismiss])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault() // also suppresses the native cancel, so onClose runs once
      e.stopPropagation()
      onClose()
    } else wrapTab(e, ref.current) // showModal() lets Tab leave for the browser chrome; keep it in the dialog instead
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
        {icon && <span className="modal-icon" aria-hidden>{icon}</span>}
        <h2 id={id} className={hideTitle ? 'sr-only' : undefined}>{title}</h2>
        <Tooltip label="Close (Esc)">
          <button type="button" className="btn icon" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.5} aria-hidden />
          </button>
        </Tooltip>
      </div>
      <div className="modal-b">{children}</div>
      {footer && <div className="modal-f">{footer}</div>}
    </dialog>
  )
}
