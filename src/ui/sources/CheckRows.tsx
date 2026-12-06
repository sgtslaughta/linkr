import { Check, LoaderCircle, Minus, X } from 'lucide-react'
import type { CheckRow } from '../../storage/checks'

const ICON = { pending: LoaderCircle, pass: Check, fail: X, na: Minus }
const WORD = { pending: 'Checking', pass: 'Passed', fail: 'Failed', na: 'Not applicable' }

/** One line for the live region once every row has finished. */
export function summary(rows: CheckRow[]): string {
  if (rows.some((r) => r.status === 'pending')) return 'Checking…'
  const failed = rows.filter((r) => r.status === 'fail').map((r) => r.label)
  return failed.length ? `Checks done. Failed: ${failed.join(', ')}.` : 'Checks done. Everything that applies passed.'
}

/** The check results: each row an icon plus a word (never colour alone), plain text and a fix hint. */
export function CheckRows({ rows, onGrant, onAgain, busy }: { rows: CheckRow[]; onGrant?(): void; onAgain(): void; busy: boolean }) {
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
