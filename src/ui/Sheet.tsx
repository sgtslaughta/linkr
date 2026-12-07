import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Check } from '../model/validate'
import { CheckNote, TriedContext, useCheckView } from './kit/CheckNote'
import { useLightDismiss, wrapTab } from './kit/lightDismiss'
import { Tooltip } from './tooltip/Tooltip'
import { plainText } from './kit/codeText'
import { undoHint } from '../text/undo'

interface SheetProps {
  title: string
  helper: string
  /** Cancel, Esc, the close button: discards. */
  onClose(): void
  /** A press outside the sheet (light dismiss). Defaults to onClose; null: the sheet stays (it is the whole page). */
  onDismiss?: (() => void) | null
  onSubmit(): void
  children: ReactNode
  /** Below Save and Cancel (e.g. the bookmarklet tip): never between the fields and the actions. */
  footer?: ReactNode
  /** Draw the eye on open: `pulse` rings once then rests in an accent outline; `still` is the outline alone (reduced motion). */
  attention?: 'pulse' | 'still'
}

/**
 * Side sheet form, non-blocking: the app stays usable beside it and a press outside closes it (that click is
 * swallowed). Esc closes; Tab stays inside; focus returns to the invoker unless the press put it somewhere.
 */
// Deliberately not kit/Dialog: a full-height side panel form, not a centred modal.
export function Sheet({ title, helper, onClose, onDismiss, onSubmit, children, footer, attention }: SheetProps) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  // The invoker, read once (a StrictMode effect re-run would see the sheet's own field).
  const [back] = useState(() => document.activeElement as HTMLElement | null)
  useEffect(() => {
    const q = (sel: string) => ref.current?.querySelector<HTMLElement>(sel)
    ;(q('[data-autofocus]') ?? q('input, textarea, select'))?.focus()
    // Deferred: an outside press moves focus after this sheet is gone; keep it where the user put it.
    return () =>
      void setTimeout(() => {
        const a = document.activeElement
        if ((!a || a === document.body) && back?.isConnected) back.focus()
      })
  }, [back])
  useLightDismiss(ref, () => (onDismiss ?? onClose)(), onDismiss !== null)
  const close = useRef(onClose)
  useEffect(() => void (close.current = onClose))
  useEffect(() => {
    // A control that disables itself (a field's Reset) drops focus to <body>: Esc still closes the sheet.
    const lost = () => {
      const a = document.activeElement
      return !a || a === document.body || (a as HTMLButtonElement).disabled === true
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && lost() && close.current()
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])
  const [tried, setTried] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    onSubmit()
    // after the verdicts render: the first field that is wrong gets focus
    setTimeout(() => ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
  }
  return (
    <>
      {/* phones and narrow windows: dims the app; a press on it is an outside press */}
      <div className="sheet-scrim" aria-hidden />
      {/* a <form> may not be a dialog (ARIA): the dialog holds the form, which lays out as if it weren't there */}
      <div
        ref={ref}
        className={attention ? `sheet attn ${attention}` : 'sheet'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onKeyDown={(e) => (e.key === 'Escape' ? (e.stopPropagation(), onClose()) : wrapTab(e, ref.current))}
      >
        <form className="sheet-form" noValidate onSubmit={submit}>
          <div className="sheet-h">
            <h2 id={id}>{title}</h2>
            <Tooltip label="Close (Esc)">
              <button type="button" className="btn icon" onClick={onClose} aria-label="Close">
                <X size={16} strokeWidth={1.5} aria-hidden />
              </button>
            </Tooltip>
          </div>
          <p className="sheet-help">{helper}</p>
          <TriedContext.Provider value={tried}>
            <div className="fields">{children}</div>
          </TriedContext.Provider>
          <div className="sheet-f">
            <Tooltip label="Save (Enter)">
              <button type="submit" className="btn pri">Save</button>
            </Tooltip>
            <Tooltip label="Discard changes (Esc)">
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
            </Tooltip>
          </div>
          {footer}
        </form>
      </div>
    </>
  )
}

const drafts = new Map<string, unknown>()

/**
 * Form state that survives a light dismiss: `keep()` stores it under `key` for the next open (only if edited),
 * `drop()` forgets it (Save, Cancel). `restored`: this open started from a kept draft.
 */
export function useDraft<T>(key: string, init: () => T) {
  const [kept] = useState(() => drafts.get(key) as T | undefined)
  const [value, set] = useState<T>(() => kept ?? init())
  const keep = () => void (JSON.stringify(value) === JSON.stringify(init()) ? drafts.delete(key) : drafts.set(key, value))
  const drop = () => void drafts.delete(key)
  return { value, set, restored: kept !== undefined, keep, drop }
}

export const RESTORED = ' Your unsaved edits are restored; Cancel discards them.'

/** A phone or touch screen: no keyboard to press shortcuts on (as SetupPage). */
const touch = () => !!window.matchMedia?.('(max-width: 767px), (pointer: coarse)').matches
/** The sheets' one undo line, or '' where there is no keyboard (P2-062, P2-064). */
export const undoNote = () => (touch() ? '' : ` Changes are one undo step (${undoHint()}).`)

interface FieldProps {
  label: string
  value: string
  onChange(v: string): void
  hint?: string
  /** Always shown. */
  error?: string
  /** A live verdict: shown after the field loses focus, then as you type once it showed an error, and after a submit. */
  check?: Check
  /** Applies the check's suggested fix; defaults to setting the value. */
  onFix?(v: string): void
  /** Show the verdict now (a form with its own submit attempt); inside a Sheet this follows its submit. */
  force?: boolean
  multiline?: boolean
  placeholder?: string
  list?: string
  mono?: boolean
  type?: 'text' | 'password' | 'url'
  /** The value was filled in for the user: focusing the field selects it (shown, and read out), so typing replaces it. */
  replaceOnType?: boolean
  /** The field the sheet focuses when it opens (else its first field). */
  autoFocus?: boolean
}

type Box = HTMLInputElement | HTMLTextAreaElement

/**
 * A filled-in value shows selected while the field has focus: on focus (Tab or click: the caret of the click that
 * focused it is undone once, after it lands), and when it arrives in a focused field. Moving the caret or typing is the user's.
 */
function useSelectFilled(on: boolean, value: string) {
  const box = useRef<Box | null>(null)
  const clicked = useRef(false)
  useEffect(() => {
    if (on && box.current && document.activeElement === box.current) box.current.select()
  }, [on, value])
  return {
    ref: (el: Box | null) => void (box.current = el),
    onFocus: (e: { currentTarget: Box }) => void (on && e.currentTarget.select()),
    // only a press that focuses the field: once it has focus (Tab in, then click), a click places the caret
    onMouseDown: (e: { currentTarget: Box }) => void (clicked.current = on && document.activeElement !== e.currentTarget),
    onClick: (e: { currentTarget: Box }) => void (clicked.current && ((clicked.current = false), e.currentTarget.select())),
  }
}

export function Field({ label, value, onChange, hint, error, check, onFix, force, multiline, placeholder, list, mono, type = 'text', replaceOnType, autoFocus }: FieldProps) {
  const id = useId()
  const view = useCheckView(check, force)
  const sel = useSelectFilled(!!replaceOnType, value)
  const c: Check | undefined = error ? { error } : view.show
  const note = c?.error || c?.warning || hint
  const props = {
    id,
    // Secrets stay uncontrolled: React mirrors a controlled value into the DOM `value` attribute.
    value: type === 'password' ? undefined : value,
    placeholder,
    title: hint ? plainText(hint) : label,
    className: mono ? 'mono' : undefined,
    'data-autofocus': autoFocus || undefined,
    'aria-invalid': !!c?.error,
    'aria-describedby': note ? `${id}-n` : undefined,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    onBlur: view.onBlur,
    ref: sel.ref,
    onFocus: sel.onFocus,
    onMouseDown: sel.onMouseDown,
    onClick: sel.onClick,
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {multiline ? <textarea rows={3} {...props} /> : <input type={type} autoComplete={type === 'password' ? 'new-password' : 'off'} spellCheck={type === 'text' && !mono ? undefined : false} list={list} {...props} />}
      <CheckNote
        id={`${id}-n`}
        hint={hint}
        check={c}
        onFix={(v) => {
          view.fixed()
          ;(onFix ?? onChange)(v)
        }}
      />
    </div>
  )
}

export function Check({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange(v: boolean): void }) {
  return (
    <Tooltip label={hint}>
      <label className="check">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        {label}
      </label>
    </Tooltip>
  )
}
