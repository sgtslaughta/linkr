import { createContext, useContext, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import type { Check } from '../../model/validate'
import { Tooltip } from '../tooltip/Tooltip'
import { codeText } from './codeText'

/** True once the surrounding form was submitted: every field then shows its verdict. */
export const TriedContext = createContext(false)

/**
 * When a field shows its verdict: after it loses focus, then live once that showed an error (or after a submit
 * attempt or an applied fix). `show` is what to display now.
 */
export function useCheckView(check: Check | undefined, force?: boolean) {
  const tried = useContext(TriedContext)
  const [snap, setSnap] = useState<Check | undefined>()
  const [live, setLive] = useState(false)
  return {
    show: (force ?? tried) || live ? check : snap,
    onBlur: () => {
      setSnap(check)
      setLive((l) => l || !!check?.error)
    },
    /** Applying a fix keeps the field live. */
    fixed: () => setLive(true),
  }
}

/** The note under a field: hint, or the verdict in its place (a warning leads with an icon), plus the fix button. `code` in a hint renders as code. */
export function CheckNote({ id, hint, check, onFix, fixLabel, keepHint }: { id: string; hint?: string; check?: Check; onFix?(v: string): void; /** Button text; defaults to `Use {fix}` (secrets must not echo the value). */ fixLabel?: string; /** A warning is added to the hint, not put in its place. */ keepHint?: boolean }) {
  const c = check ?? {}
  const msg = c.error || (c.warning && keepHint && hint ? `${c.warning}. ${hint}` : c.warning) || hint
  if (!msg && !c.fix) return null
  const warn = !c.error && !!c.warning
  const note = (
    <>
      <small id={id} className={c.error ? 'err' : warn ? 'warn' : undefined} role={c.error ? 'alert' : warn ? 'status' : undefined}>
        {warn && <TriangleAlert size={12} strokeWidth={2} aria-hidden />}
        {codeText(msg ?? '')}
      </small>
      {c.fix && onFix && (
        <Tooltip label="Put this suggestion in the field">
          <button type="button" className="btn fix" onClick={() => onFix(c.fix!)}>
            {fixLabel ?? `Use ${c.fix}`}
          </button>
        </Tooltip>
      )}
    </>
  )
  // the fix sits beside its message, so a verdict adds no row of its own and the fields below barely move (P2-063)
  return c.fix && onFix ? <div className="note-fix">{note}</div> : note
}
