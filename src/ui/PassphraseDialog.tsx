import { useState, type FormEvent } from 'react'
import { activeSource, unlock } from '../storage/connect'
import { NEED_PASSPHRASE } from '../storage/sources'
import { useLibrary } from '../store/library'
import { Dialog } from './kit/Dialog'
import { toast } from './kit/toast'
import { Check } from './Sheet'
import { SecretField } from './kit/SecretField'
import { Tooltip } from './tooltip/Tooltip'

const REMEMBER_HINT = 'Skip this step next time on this device'
/** Shown only once Remember is ticked: what that costs. */
const REMEMBER_RISK = 'The passphrase will be stored unencrypted in this browser. Anyone using this browser profile can open your library.'

/** Asks for the passphrase of the locked active source. Kept in memory; stored only when "Remember" is ticked. */
export function PassphraseDialog({ open, onClose, goQuery }: { open: boolean; onClose(): void; goQuery?: string }) {
  return (
    <Dialog open={open} title="Unlock your library" onClose={onClose} fallbackFocus={() => document.querySelector('.sync')}>
      <UnlockForm onClose={onClose} goQuery={goQuery} />
    </Dialog>
  )
}

function UnlockForm({ onClose, goQuery }: { onClose(): void; goQuery?: string }) {
  const [pass, setPass] = useState('')
  const [rememberIt, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const name = activeSource()?.name ?? 'This source'
  const wrong = useLibrary((s) => s.status === 'locked' && s.statusMessage !== NEED_PASSPHRASE)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!pass) return setError('Enter the passphrase you chose when you turned on encryption.')
    setBusy(true)
    setError('')
    const ok = await unlock(pass, rememberIt)
    setBusy(false)
    if (!ok) return setError('That passphrase did not unlock this source. Check it and try again.')
    toast.success(`Unlocked ${name}.`)
    onClose()
  }

  return (
    <form onSubmit={submit} noValidate className="stack">
      <p>{name} is encrypted. Enter its passphrase to see your links and save changes on this device.</p>
      {goQuery !== undefined && (
        <p className="note">
          Go-links read your library on this device, and it is encrypted. Unlock it to open the go-link “{goQuery}”, or choose
          Not now to search for it instead.
        </p>
      )}
      <SecretField
        label="Passphrase"
        initial=""
        onChange={setPass}
        stored={false}
        autoComplete="current-password"
        placeholder="Case-sensitive, as you set it"
        error={error || (wrong ? 'That passphrase did not unlock this source. Check it and try again.' : '')}
      />
      <p className="note">If you lose this passphrase, your links can’t be recovered.</p>
      {/* its own stack: the risk note indents under the checkbox (.check + .note); the Not now note below does not */}
      <div className="stack">
        <Check label="Remember on this device" hint={REMEMBER_HINT} checked={rememberIt} onChange={setRemember} />
        {rememberIt && <p className="note warn">{REMEMBER_RISK}</p>}
      </div>
      <p className="note">Not now keeps the library locked; nothing is lost.</p>
      <div className="form-acts">
        <Tooltip label="Unlock with this passphrase (Enter)">
          <button type="submit" className="btn pri" disabled={busy}>
            {busy ? 'Unlocking…' : 'Unlock'}
          </button>
        </Tooltip>
        <Tooltip label="Close. The library stays locked and nothing is saved (Esc)">
          <button type="button" className="btn" onClick={onClose}>
            Not now
          </button>
        </Tooltip>
      </div>
    </form>
  )
}
