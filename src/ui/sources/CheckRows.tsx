import { useState } from 'react'
import { Check, LoaderCircle, Minus, X } from 'lucide-react'
import type { CheckRow } from '../../storage/checks'
import { SecretField } from '../kit/SecretField'

const ICON = { pending: LoaderCircle, pass: Check, fail: X, na: Minus }
const WORD = { pending: 'Checking', pass: 'Passed', fail: 'Failed', na: 'Not applicable' }

/** One line for the live region once every row has finished. */
export function summary(rows: CheckRow[]): string {
  if (rows.some((r) => r.status === 'pending')) return 'Checking…'
  const failed = rows.filter((r) => r.status === 'fail').map((r) => r.label)
  return failed.length ? `Checks done. Failed: ${failed.join(', ')}.` : 'Checks done. Everything that applies passed.'
}

/** The passphrase of an encrypted file, inside its row: checked right away, never stored here. */
function Unlock({ onPassphrase }: { onPassphrase(p: string): void }) {
  const [p, setP] = useState('')
  const go = () => p && onPassphrase(p)
  return (
    // Enter unlocks (not the wizard's Continue)
    <div className="chk-pass" onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), go())}>
      <SecretField label="Passphrase" initial="" onChange={setP} hint="Kept in memory for this session unless you choose otherwise later." />
      <button type="button" className="btn" title="Check that this passphrase opens the file" onClick={go}>
        Unlock
      </button>
    </div>
  )
}

interface Props {
  rows: CheckRow[]
  onGrant?(): void
  /** The file is encrypted: try this passphrase. */
  onPassphrase?(p: string): void
  onAgain(): void
  busy: boolean
}

/** The check results: each row an icon plus a word (never colour alone), plain text and a fix hint. */
export function CheckRows({ rows, onGrant, onPassphrase, onAgain, busy }: Props) {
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
                {r.action === 'passphrase' && onPassphrase && <Unlock onPassphrase={onPassphrase} />}
                {r.action === 'grant' && onGrant && (
                  <button type="button" className="btn" title="Let Linkr save to this file (the browser asks)" onClick={onGrant}>
                    Allow saving
                  </button>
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
        <button type="button" className="btn" disabled={busy} title="Run every check again" onClick={onAgain}>
          {busy ? 'Checking…' : 'Check again'}
        </button>
      </div>
    </div>
  )
}
