import { useEffect, useId, useRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

interface Props {
  label: string
  /** Value to put back when the field remounts (set as a property, never an attribute). */
  initial: string
  onChange(v: string): void
  hint?: string
  error?: string
  /** False when the secret is not stored at all: drops the "Stored only on this device" note. */
  stored?: boolean
}

export const STORED_HERE = 'Stored only on this device.'

/**
 * Password-style field with a show/hide toggle. Uncontrolled: React would otherwise mirror the secret into the
 * DOM `value` attribute. The hint always says the secret stays on this device.
 */
export function SecretField({ label, initial, onChange, hint, error, stored = true }: Props) {
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  const [shown, setShown] = useState(false)
  const [first] = useState(initial)
  useEffect(() => {
    if (ref.current && first) ref.current.value = first
  }, [first])
  const note = [error, hint, !stored || /stored only on this device/i.test(hint ?? '') ? '' : STORED_HERE].filter(Boolean).join(' ')
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="secret">
        <input
          ref={ref}
          id={id}
          type={shown ? 'text' : 'password'}
          className="mono"
          autoComplete="new-password"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby={`${id}-n`}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="btn icon"
          aria-label={`Show ${label}`}
          aria-pressed={shown}
          aria-controls={id}
          title={shown ? 'Hide it again' : 'Show what you typed'}
          onClick={() => setShown((s) => !s)}
        >
          {shown ? <EyeOff size={16} strokeWidth={1.5} aria-hidden /> : <Eye size={16} strokeWidth={1.5} aria-hidden />}
        </button>
      </div>
      <small id={`${id}-n`} className={error ? 'err' : undefined} role={error ? 'alert' : undefined}>
        {note}
      </small>
    </div>
  )
}
