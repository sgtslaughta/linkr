import { useEffect, useRef, useState } from 'react'
import { checkSource, type CheckRow } from '../../storage/checks'
import { secretsFor } from '../../storage/connect'
import { getFileHandle } from '../../storage/file'
import { setSourceSync } from '../../storage/setup'
import type { SourceConfig } from '../../storage/types'
import { toast } from '../kit/toast'
import { CHECK_ONLY_PASS, CheckRows } from './CheckRows'
import { SyncControls, withDefaults } from './SyncControls'
import { Tooltip } from '../tooltip/Tooltip'

/** Step 3 again for a saved source, with its stored token and handle. */
export function CheckPanel({ s }: { s: SourceConfig }) {
  const [rows, setRows] = useState<CheckRow[]>([])
  const [busy, setBusy] = useState(false)
  const gen = useRef(0)
  const handle = useRef<Awaited<ReturnType<typeof getFileHandle>>>(undefined)
  /** `typed`: a passphrase entered in the Encryption row (checked, not stored). */
  const typed = useRef<string | undefined>(undefined)
  const run = async () => {
    const my = ++gen.current
    setBusy(true)
    const kept = await secretsFor(s)
    const token = kept.token
    const passphrase = typed.current ?? kept.passphrase
    if (s.kind === 'file') handle.current = await getFileHandle(s.id)
    await checkSource({ cfg: s, token, passphrase, handle: handle.current }, (r) => my === gen.current && setRows(r))
    if (my === gen.current) setBusy(false)
  }
  useEffect(() => {
    const t = setTimeout(() => void run())
    const g = gen
    return () => {
      clearTimeout(t)
      g.current++
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per source
  }, [s.id])
  const grant = async () => {
    await handle.current?.requestPermission?.({ mode: 'readwrite' }).catch(() => 'denied')
    await run()
  }
  return <CheckRows rows={rows} busy={busy} onAgain={() => void run()} onGrant={() => void grant()} onPassphrase={(p) => ((typed.current = p), void run())} passNote={CHECK_ONLY_PASS} />
}

/** Step 4's settings for a saved source; Save applies them (the active source reopens with them). */
export function SyncPanel({ s, onDone }: { s: SourceConfig; onDone(): void }) {
  const [v, setV] = useState(withDefaults(s.sync))
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try {
      await setSourceSync(s, v)
      toast.success(`Sync settings saved for ${s.name}.`)
      onDone()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="stack">
      <SyncControls value={v} onChange={setV} readOnly={s.readOnly} />
      <div className="form-acts">
        <Tooltip label="Use these settings from now on">
          <button type="button" className="btn pri" disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save settings'}
          </button>
        </Tooltip>
      </div>
    </div>
  )
}
