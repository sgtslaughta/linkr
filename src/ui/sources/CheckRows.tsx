import { useState } from 'react'
import { Check, LoaderCircle, Minus, X } from 'lucide-react'
import type { CheckRow } from '../../storage/checks'
import { SecretField } from '../kit/SecretField'
import { Tooltip } from '../tooltip/Tooltip'

const ICON = { pending: LoaderCircle, pass: Check, fail: X, na: Minus }
const WORD = { pending: 'Checking', pass: 'Passed', fail: 'Failed', na: 'Not applicable' }

/** One line for the live region once every row has finished. */
export function summary(rows: CheckRow[]): string {
  if (rows.some((r) => r.status === 'pending')) return 'Checking…'
  const failed = rows.filter((r) => r.status === 'fail').map((r) => r.label)
  return failed.length ? `Checks done. Failed: ${failed.join(', ')}.` : 'Checks done. Everything that applies passed.'
}

/** Where a passphrase typed in the wizard lives: the session's memory only (connect.ts `passes`); Remember at unlock saves it. */
export const MEMORY_PASS = 'Kept only in memory until you reload; Linkr saves it only if you choose Remember when you unlock it.'
const WIZARD_PASS = `Used to check this file. ${MEMORY_PASS}`
export const CHECK_ONLY_PASS = 'Used for this check only; not kept.'

/** The passphrase of an encrypted file, inside its row: checked right away, never stored here. */
function Unlock({ onPassphrase, note }: { onPassphrase(p: string): void; note: string }) {
  const [p, setP] = useState('')
  const go = () => p && onPassphrase(p)
  return (
    // Enter unlocks (not the wizard's Continue)
    <div className="chk-pass" onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), go())}>
      <SecretField label="Passphrase" initial="" onChange={setP} hint={note} stored={false} placeholder="Case-sensitive, as you set it" autoComplete="current-password" />
      <Tooltip label="Check that this passphrase opens the file">
        <button type="button" className="btn" onClick={go}>
          Unlock
        </button>
      </Tooltip>
    </div>
  )
}

interface Props {
  rows: CheckRow[]
  onGrant?(): void
  /** The file is encrypted: try this passphrase. */
  onPassphrase?(p: string): void
  /** What happens to that passphrase here (it is never stored by this field). */
  passNote?: string
  onAgain(): void
  busy: boolean
}

/** The check results: each row an icon plus a word (never colour alone), plain text and a fix hint. */
export function CheckRows({ rows, onGrant, onPassphrase, passNote = WIZARD_PASS, onAgain, busy }: Props) {
  return (
    <div className="chk">
      <ul className="chk-l">
        {rows.map((r) => {
          const I = ICON[r.status]
          return (
            <li key={r.id} className={`chk-r ${r.status}`}>
              <span className="chk-i" aria-hidden>
                <I size={16} strokeWidth={2} className={r.status === 'pending' ? 'spin' : undefined} />
              </span>
              <span className="chk-n">
                {r.label}
                <span className="sr-only">: {WORD[r.status]}.</span>
              </span>
              <span className="chk-t">
                {r.text}
                {r.hint && <small className="chk-h">{r.hint}</small>}
                {r.action === 'passphrase' && onPassphrase && <Unlock onPassphrase={onPassphrase} note={passNote} />}
                {r.action === 'grant' && onGrant && (
                  <Tooltip label="Let Linkr save to this file (the browser asks)">
                    <button type="button" className="btn" onClick={onGrant}>
                      Allow saving
                    </button>
                  </Tooltip>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      <p className="sr-only" role="status" aria-live="polite">
        {summary(rows)}
      </p>
      <div className="form-acts">
        <Tooltip label="Run every check again">
          <button type="button" className="btn" disabled={busy} onClick={onAgain}>
            {busy ? 'Checking…' : 'Check again'}
          </button>
        </Tooltip>
      </div>
    </div>
  )
}
