import { useState } from 'react'
import { Ellipsis, Lock } from 'lucide-react'
import { activate, encryptActive, forget, KIND_LABEL, repoRisk, saveDraftHere, useSources } from '../../storage/connect'
import { renameSource, syncActiveNow } from '../../storage/setup'
import type { SourceConfig } from '../../storage/types'
import { useLibrary } from '../../store/library'
import { EmptyState } from '../kit/EmptyState'
import { MenuButton, type MenuItem } from '../kit/Menu'
import { toast } from '../kit/toast'
import { Field } from '../Sheet'
import { HelpLink } from '../help/HelpLink'
import { useSwitchGuard } from '../SwitchGuard'
import { syncsWith, whereOf } from './kinds'
import { PassForm } from './PassForm'
import { RepoWarning } from './WizardSteps'
import { Tooltip } from '../tooltip/Tooltip'
import { useReadOnlyWhy } from '../readOnly'

const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e))
type Mode = 'confirm' | 'encrypt' | 'encrypt-save' | 'rename' | 'warn'
type RowMode = { id: string; mode: Mode; warn?: string }

interface Props {
  onDone(): void
  /** Open a sub-view for a source: its connection check or its sync settings. */
  onPanel(p: { mode: 'check' | 'sync'; s: SourceConfig }): void
}

/** Saved sources: Switch, and a row menu with Check connection, Sync settings, Sync now, Rename, Remove and more. */
export function SourceList({ onDone, onPanel }: Props) {
  const { sources, activeId } = useSources()
  const why = useReadOnlyWhy() // locked: unlock first; else the read-only reason
  const readOnly = !!why
  // the in-use source's trouble, as the status chip that opened this says it, with a way to fix it
  const trouble = useLibrary((s) => (s.status === 'error' || s.status === 'offline' ? s.statusMessage : ''))
  const [row, setRow] = useState<RowMode | null>(null)
  const [name, setName] = useState('')
  const { guard, dialog } = useSwitchGuard()
  const run = async (act: () => Promise<void>, msg: string) => {
    try {
      await act()
      toast.success(msg)
      return true
    } catch (e) {
      toast.error(msgOf(e))
      return false
    }
  }
  const remove = (s: SourceConfig) =>
    forget(s.id).then(
      () => toast(`Removed ${s.name} from this device.`),
      (e) => toast.error(msgOf(e), { label: 'Remove anyway', title: 'Remove it and drop the unsaved edits', run: () =>
          void forget(s.id, true).then(
            () => toast(`Removed ${s.name} from this device.`),
            (e2) => toast.error(msgOf(e2)),
          ),
      }),
    )
  const saveHere = async (s: SourceConfig, passphrase?: string) => {
    const cfg = passphrase ? { ...s, encrypted: true } : s
    if (await run(() => saveDraftHere({ cfg, passphrase }), `Saved the library to ${s.name}.`)) onDone()
  }
  const askSaveHere = async (s: SourceConfig) => {
    const warn = await repoRisk(s)
    if (warn) setRow({ id: s.id, mode: 'warn', warn })
    else await saveHere(s)
  }
  const items = (s: SourceConfig, active: boolean): MenuItem[] => [
    { label: 'Check connection', title: 'Run the connection checks again', onSelect: () => onPanel({ mode: 'check', s }) },
    ...(syncsWith(s.kind, true) ? [{ label: 'Sync settings…', title: 'Autosave and how often to look for outside changes', onSelect: () => onPanel({ mode: 'sync', s }) }] : []),
    ...(active && s.kind !== 'idb' ? [{ label: 'Sync now', title: 'Save pending edits, then load changes from the source', onSelect: () => void run(syncActiveNow, `Synced with ${s.name}.`) }] : []),
    ...(!active && s.kind !== 'url' && !s.readOnly
      ? [{ label: 'Save library here', title: why ?? `Write the current library to ${s.name}, replacing what it holds`, disabled: readOnly, onSelect: () => void askSaveHere(s) }]
      : []),
    ...(active && !s.encrypted && s.kind !== 'url' && !s.readOnly ? [{ label: 'Encrypt…', title: 'Encrypt this source with a passphrase', onSelect: () => setRow({ id: s.id, mode: 'encrypt' }) }] : []),
    { label: 'Rename…', title: 'Change how this source appears in the list', onSelect: () => (setName(s.name), setRow({ id: s.id, mode: 'rename' })) },
    { label: 'Remove…', title: `Forget ${s.name} on this device`, onSelect: () => setRow({ id: s.id, mode: 'confirm' }) },
  ]

  if (!sources.length) return <EmptyState level={3} title="Not connected to any storage" helper="This library is saved in this browser only. Connect GitHub, GitLab or a file to use it on other devices." help="storage-overview" />
  return (
    <section aria-labelledby="src-saved">
      <h3 id="src-saved" className="cap">Saved on this device</h3>
      <ul className="srcs">
        {sources.map((s) => {
          const active = s.id === activeId
          const mine = row?.id === s.id ? row : null
          return (
            <li key={s.id} className={active ? 'on' : undefined}>
              <div className="src-t">
                <span className="src-n">
                  {s.name}
                  {s.encrypted && <Lock size={12} strokeWidth={1.5} aria-label="Encrypted" />}
                </span>
                <span className="src-k">
                  {KIND_LABEL[s.kind]} · {whereOf(s)}
                  {s.readOnly && ' · Read-only'}
                  {active && <b> · In use</b>}
                </span>
              </div>
              {mine?.mode === 'confirm' ? (
                <div className="src-a" role="group" aria-label={`Remove ${s.name}?`}>
                  <span className="src-q">Forget it here? The file itself stays.</span>
                  <Tooltip label="Forget this source and its token on this device">
                    <button type="button" className="btn danger" onClick={() => (setRow(null), void remove(s))}>
                      Remove
                    </button>
                  </Tooltip>
                  <Tooltip label="Keep this source">
                    <button type="button" className="btn" onClick={() => setRow(null)}>
                      Keep
                    </button>
                  </Tooltip>
                </div>
              ) : (
                <div className="src-a">
                  {!active && (
                    <Tooltip label="Open this source in place of the current library">
                      <button type="button" className="btn" onClick={() => guard((leave) => void run(async () => { await activate(s, leave); onDone() }, `Switched to ${s.name}.`))}>
                        Switch
                      </button>
                    </Tooltip>
                  )}
                  <MenuButton label={`Options for ${s.name}`} text="Options" title="Check, sync, rename or remove this source" lead={<Ellipsis size={16} strokeWidth={1.5} aria-hidden />} items={items(s, active)} />
                </div>
              )}
              {active && trouble && (
                <p className="note warn src-err">
                  {trouble} <HelpLink topic="troubleshooting" />
                </p>
              )}
              {mine?.mode === 'rename' && (
                <form
                  className="src-enc stack"
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault()
                    void run(() => renameSource(s, name), 'Renamed.').then(() => setRow(null))
                  }}
                >
                  <Field label="Name" value={name} onChange={setName} hint="How this source appears in the list." placeholder="Work links" />
                  <div className="form-acts">
                    <Tooltip label="Save the new name (Enter)">
                      <button type="submit" className="btn pri">
                        Rename
                      </button>
                    </Tooltip>
                    <Tooltip label="Keep the old name">
                      <button type="button" className="btn" onClick={() => setRow(null)}>
                        Cancel
                      </button>
                    </Tooltip>
                  </div>
                </form>
              )}
              {mine?.mode === 'warn' && mine.warn && (
                <RepoWarning text={mine.warn} onEncrypt={() => setRow({ id: s.id, mode: 'encrypt-save' })} onPlain={() => (setRow(null), void saveHere(s))} />
              )}
              {mine?.mode === 'encrypt' && (
                <PassForm submit="Encrypt and save" onSubmit={async (p) => { await encryptActive(p); toast('This source is now encrypted.'); setRow(null) }} />
              )}
              {mine?.mode === 'encrypt-save' && <PassForm submit="Encrypt and save here" onSubmit={(p) => saveHere(s, p)} />}
            </li>
          )
        })}
      </ul>
      {dialog}
    </section>
  )
}
