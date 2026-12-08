import type { KeyboardEvent, RefObject } from 'react'
import { X } from 'lucide-react'
import { Tooltip } from './tooltip/Tooltip'

interface Props {
  inputRef: RefObject<HTMLInputElement | null>
  value: string
  onValue(v: string): void
  label: string
  placeholder: string
  /** id of the list it filters */
  controls: string
  /** keys the caller handles first (ArrowDown into the list); preventDefault to claim one */
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void
}

/** A nav section's filter field: clear (×) button; Esc clears, and Esc on an empty field leaves it. */
export function NavFind({ inputRef, value, onValue, label, placeholder, controls, onKeyDown }: Props) {
  const clear = () => {
    onValue('')
    inputRef.current?.focus()
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e)
    if (e.defaultPrevented || e.key !== 'Escape') return
    // the first Esc clears and stays; the next leaves the field and goes on to the shell (closes the drawer)
    if (value) {
      e.preventDefault()
      clear()
    } else e.currentTarget.blur()
  }
  return (
    <div className="nav-find">
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onValue(e.target.value)}
        onKeyDown={onKey}
        placeholder={placeholder}
        aria-label={label}
        aria-controls={controls}
        autoComplete="off"
        spellCheck={false}
      />
      {value && (
        <Tooltip label="Clear (Esc)">
          <button type="button" className="nav-find-x" tabIndex={-1} aria-label="Clear" onClick={clear}>
            <X size={14} strokeWidth={1.5} aria-hidden />
          </button>
        </Tooltip>
      )}
    </div>
  )
}
