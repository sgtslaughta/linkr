import { useEffect, useId, useRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import type { Check } from '../../model/validate'
import { CheckNote, useCheckView } from './CheckNote'
import { Tooltip } from '../tooltip/Tooltip'

interface Props {
  label: string
  /** Value to put back when the field remounts (set as a property, never an attribute). */
  initial: string
  onChange(v: string): void
  hint?: string
  error?: string
  /** A live verdict, shown like a Field's: after blur, then as you type; the fix button rewrites the value. */
  check?: Check
  force?: boolean
  /** Keep the hint beside a warning (a passphrase's strength and where it is kept). */
  keepHint?: boolean
  /** False when the secret is not stored at all: drops the "Stored only on this device" note. */
  stored?: boolean
  /** A format hint (`github_pat_…`), never an example secret. */
  placeholder?: string
  /** 'current-password' for a secret the user already has (unlock). */
  autoComplete?: 'new-password' | 'current-password'
}

export const STORED_HERE = 'Stored only on this device.'

/**
 * Password-style field with a show/hide toggle. Uncontrolled: React would otherwise mirror the secret into the
 * DOM `value` attribute. The hint always says the secret stays on this device.
 */
export function SecretField({ label, initial, onChange, hint, error, check, force, keepHint, stored = true, placeholder, autoComplete = 'new-password' }: Props) {
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  const [shown, setShown] = useState(false)
  const [first] = useState(initial)
  useEffect(() => {
    if (ref.current && first) ref.current.value = first
  }, [first])
  const view = useCheckView(check, force)
  const c: Check | undefined = error ? { error } : view.show
  const note = [hint, !stored || /stored only on this device/i.test(hint ?? '') ? '' : STORED_HERE].filter(Boolean).join(' ')
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="secret">
        <input
          ref={ref}
          id={id}
          type={shown ? 'text' : 'password'}
          className="mono"
          autoComplete={autoComplete}
          placeholder={placeholder}
          spellCheck={false}
          aria-invalid={!!c?.error}
          aria-describedby={note || c?.error || c?.warning ? `${id}-n` : undefined}
          onChange={(e) => onChange(e.target.value)}
          onBlur={view.onBlur}
        />
        <Tooltip label={shown ? 'Hide it again' : 'Show what you typed'}>
          <button
            type="button"
            className="btn icon"
            aria-label={`Show ${label}`}
            aria-pressed={shown}
            aria-controls={id}
            onClick={() => setShown((s) => !s)}
          >
            {shown ? <EyeOff size={16} strokeWidth={1.5} aria-hidden /> : <Eye size={16} strokeWidth={1.5} aria-hidden />}
          </button>
        </Tooltip>
      </div>
      <CheckNote
        id={`${id}-n`}
        hint={note}
        keepHint={keepHint}
        fixLabel="Remove spaces"
        check={c}
        onFix={(v) => {
          view.fixed()
          if (ref.current) ref.current.value = v
          onChange(v)
        }}
      />
    </div>
  )
}
