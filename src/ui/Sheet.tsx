import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface SheetProps {
  title: string
  helper: string
  onClose(): void
  onSubmit(): void
  children: ReactNode
}

/** Side sheet form. The shell is `inert` while open; Esc closes; focus returns to the invoker. */
// Deliberately not kit/Dialog: a full-height side panel form, not a centred modal.
export function Sheet({ title, helper, onClose, onSubmit, children }: SheetProps) {
  const ref = useRef<HTMLFormElement>(null)
  const id = useId()
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    ref.current?.querySelector<HTMLElement>('input, textarea, select')?.focus()
    // after the shell drops `inert`
    return () => void setTimeout(() => back?.isConnected && back.focus())
  }, [])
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
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit()
  }
  return (
    <>
      <div className="sheet-scrim" onClick={onClose} aria-hidden />
      <form
        ref={ref}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        noValidate
        onSubmit={submit}
        onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onClose())}
      >
        <div className="sheet-h">
          <h2 id={id}>{title}</h2>
          <button type="button" className="btn icon" onClick={onClose} aria-label="Close" title="Close (Esc)">
            <X size={16} strokeWidth={1.5} aria-hidden />
          </button>
        </div>
        <p className="sheet-help">{helper}</p>
        <div className="fields">{children}</div>
        <div className="sheet-f">
          <button type="submit" className="btn pri" title="Save (Enter)">Save</button>
          <button type="button" className="btn" onClick={onClose} title="Discard changes (Esc)">Cancel</button>
        </div>
      </form>
    </>
  )
}

interface FieldProps {
  label: string
  value: string
  onChange(v: string): void
  hint?: string
  error?: string
  multiline?: boolean
  placeholder?: string
  list?: string
  mono?: boolean
  type?: 'text' | 'password' | 'url'
}

export function Field({ label, value, onChange, hint, error, multiline, placeholder, list, mono, type = 'text' }: FieldProps) {
  const id = useId()
  const note = error || hint
  const props = {
    id,
    // Secrets stay uncontrolled: React mirrors a controlled value into the DOM `value` attribute.
    value: type === 'password' ? undefined : value,
    placeholder,
    title: hint ?? label,
    className: mono ? 'mono' : undefined,
    'aria-invalid': !!error,
    'aria-describedby': note ? `${id}-n` : undefined,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {multiline ? <textarea rows={3} {...props} /> : <input type={type} autoComplete={type === 'password' ? 'new-password' : 'off'} spellCheck={type === 'text' && !mono ? undefined : false} list={list} {...props} />}
      {note && (
        <small id={`${id}-n`} className={error ? 'err' : undefined} role={error ? 'alert' : undefined}>
          {note}
        </small>
      )}
    </div>
  )
}

export function Check({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange(v: boolean): void }) {
  return (
    <label className="check" title={hint}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}
