import { useState, type FormEvent } from 'react'
import { SecretField } from '../kit/SecretField'
import { hasErrors, MIN_PASS, passErrors } from '../sourceForm'
import { strength } from './ConnectFields'
import { Tooltip } from '../tooltip/Tooltip'

/** Passphrase typed twice, then `onSubmit`. Errors from it are shown inline. */
export function PassForm({ submit, onSubmit }: { submit: string; onSubmit(pass: string): Promise<void> }) {
  const [f, setF] = useState({ pass: '', pass2: '' })
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const errors = tried ? passErrors(f) : {}
  const go = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (hasErrors(passErrors(f))) return
    setBusy(true)
    setError('')
    try {
      await onSubmit(f.pass)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="src-enc stack" onSubmit={go} noValidate>
      <p className="note warn">If you lose this passphrase, your links can’t be recovered.</p>
      <SecretField label="Passphrase" initial="" onChange={(v) => setF((p) => ({ ...p, pass: v }))} error={errors.pass} placeholder="A few unrelated words work well" hint={f.pass ? strength(f.pass) : `At least ${MIN_PASS} characters.`} />
      <SecretField label="Repeat passphrase" initial="" onChange={(v) => setF((p) => ({ ...p, pass2: v }))} error={errors.pass2} placeholder="The same passphrase again" hint="Type it again to rule out typos." />
      {error && (
        <p className="form-err" role="alert">
          {error}
        </p>
      )}
      <div className="form-acts">
        <Tooltip label="Encrypt with this passphrase and save now (Enter)">
          <button type="submit" className="btn pri" disabled={busy}>
            {busy ? 'Saving…' : submit}
          </button>
        </Tooltip>
      </div>
    </form>
  )
}
