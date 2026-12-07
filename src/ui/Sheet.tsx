import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Check } from '../model/validate'
import { CheckNote, TriedContext, useCheckView } from './kit/CheckNote'
import { useLightDismiss, wrapTab } from './kit/lightDismiss'
import { Tooltip } from './tooltip/Tooltip'

interface SheetProps {
  title: string
  helper: string
  /** Cancel, Esc, the close button: discards. */
  onClose(): void
  /** A press outside the sheet (light dismiss). Defaults to onClose; null: the sheet stays (it is the whole page). */
  onDismiss?: (() => void) | null
  onSubmit(): void
  children: ReactNode
}

/**
 * Side sheet form, non-blocking: the app stays usable beside it and a press outside closes it (that click is
 * swallowed). Esc closes; Tab stays inside; focus returns to the invoker unless the press put it somewhere.
 */
// Deliberately not kit/Dialog: a full-height side panel form, not a centred modal.
export function Sheet({ title, helper, onClose, onDismiss, onSubmit, children }: SheetProps) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  // The invoker, read once (a StrictMode effect re-run would see the sheet's own field).
  const [back] = useState(() => document.activeElement as HTMLElement | null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('input, textarea, select')?.focus()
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
        className="sheet"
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
  /** The value was filled in for the user: the first typed or pasted text replaces it rather than adding to it. */
  replaceOnType?: boolean
}

/** Select all before a keystroke or paste lands, so it replaces the value (not with shortcuts or caret keys). */
const replaceAll = (e: { key?: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; currentTarget: HTMLInputElement | HTMLTextAreaElement }) => {
  if (e.key !== undefined && (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey)) return
  const el = e.currentTarget
  if (el.selectionStart === el.selectionEnd) el.select()
}

export function Field({ label, value, onChange, hint, error, check, onFix, force, multiline, placeholder, list, mono, type = 'text', replaceOnType }: FieldProps) {
  const id = useId()
  const view = useCheckView(check, force)
  const c: Check | undefined = error ? { error } : view.show
  const note = c?.error || c?.warning || hint
  const props = {
    id,
    // Secrets stay uncontrolled: React mirrors a controlled value into the DOM `value` attribute.
    value: type === 'password' ? undefined : value,
    placeholder,
    title: hint ?? label,
    className: mono ? 'mono' : undefined,
    'aria-invalid': !!c?.error,
    'aria-describedby': note ? `${id}-n` : undefined,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    onBlur: view.onBlur,
    onKeyDown: replaceOnType ? replaceAll : undefined,
    onPaste: replaceOnType ? replaceAll : undefined,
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
