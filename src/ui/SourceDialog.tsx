import { useState } from 'react'
import { Lock } from 'lucide-react'
import { activate, encryptActive, forget, KIND_LABEL, openDraft, repoRisk, saveDraftHere, useSources } from '../storage/connect'
import type { SourceConfig } from '../storage/types'
import { useLibrary } from '../store/library'
import { Dialog } from './kit/Dialog'
import { EmptyState } from './kit/EmptyState'
import { toast } from './kit/toast'
import { EncryptFields, KindFields, PassForm, useSourceForm } from './SourceFields'
import { Field } from './Sheet'
import { useSwitchGuard } from './SwitchGuard'
import { emptyForm, toDraft, type AddKind } from './sourceForm'

const ADD_KINDS: AddKind[] = ['gist', 'github-file', 'gitlab-snippet', 'gitlab-file', 's3', 'idb', 'url']
const where = (s: SourceConfig) =>
  'url' in s ? s.url : 'gistId' in s ? `gist ${s.gistId}` : 'repo' in s ? `${s.owner}/${s.repo}/${s.path}` : 'snippetId' in s ? `${s.host} snippet ${s.snippetId}` : 'projectId' in s ? `${s.host} ${s.projectId}/${s.path}` : 'bucket' in s ? `${s.endpoint} ${s.bucket}/${s.key}` : 'this device only'
const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** List, switch, remove, encrypt and add sources; "Save library here" writes the current library to one. */
export function SourceDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  return (
    <Dialog open={open} wide title="Sources" onClose={onClose}>
      <SourceList onDone={onClose} />
      <AddSource onDone={onClose} />
    </Dialog>
  )
}

/** "This repo is public…" with a way to encrypt first or go ahead. */
function RepoWarning({ text, onEncrypt, onPlain }: { text: string; onEncrypt(): void; onPlain(): void }) {
  return (
    <div className="warn-box" role="alert">
      <p>{text}</p>
      <div className="form-acts">
        <button type="button" className="btn pri" title="Turn on encryption for this source" onClick={onEncrypt}>
          Encrypt first
        </button>
        <button type="button" className="btn" title="Save without encryption. Anyone who can read the repo can read it." onClick={onPlain}>
          Save unencrypted
        </button>
      </div>
    </div>
  )
}

type RowMode = { id: string; mode: 'confirm' | 'encrypt' | 'encrypt-save'; warn?: undefined } | { id: string; mode: 'warn'; warn: string }

function SourceList({ onDone }: { onDone(): void }) {
  const { sources, activeId } = useSources()
  const readOnly = useLibrary((s) => s.readOnly)
  const [row, setRow] = useState<RowMode | null>(null)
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

  if (!sources.length) return <EmptyState level={3} title="No sources yet" helper="Add one below. Your library is saved there and synced from there." />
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
                  {KIND_LABEL[s.kind]} · {where(s)}
                  {active && <b> · In use</b>}
                </span>
              </div>
              {mine?.mode === 'confirm' ? (
                <div className="src-a" role="group" aria-label={`Remove ${s.name}?`}>
                  <span className="src-q">Forget it here? The file itself stays.</span>
                  <button type="button" className="btn danger" title="Forget this source and its token on this device" onClick={() => (setRow(null), void remove(s))}>
                    Remove
                  </button>
                  <button type="button" className="btn" title="Keep this source" onClick={() => setRow(null)}>
                    Keep
                  </button>
                </div>
              ) : (
                <div className="src-a">
                  {!active && (
                    <button type="button" className="btn" title="Open this source. Its contents replace what is shown now." onClick={() => guard((leave) => void run(async () => { await activate(s, leave); onDone() }, `Switched to ${s.name}.`))}>
                      Switch
                    </button>
                  )}
                  {!active && s.kind !== 'url' && (
                    <button type="button" className="btn" disabled={readOnly} title={readOnly ? 'This library is read-only' : `Write the current library to ${s.name}, replacing what it holds`} onClick={() => void askSaveHere(s)}>
                      Save here
                    </button>
                  )}
                  {active && !s.encrypted && s.kind !== 'url' && (
                    <button type="button" className="btn" aria-expanded={mine?.mode === 'encrypt'} title="Encrypt this source with a passphrase" onClick={() => setRow(mine?.mode === 'encrypt' ? null : { id: s.id, mode: 'encrypt' })}>
                      Encrypt…
                    </button>
                  )}
                  <button type="button" className="btn" title={`Forget ${s.name} on this device`} onClick={() => setRow({ id: s.id, mode: 'confirm' })}>
                    Remove
                  </button>
                </div>
              )}
              {mine?.mode === 'warn' && (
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

function AddSource({ onDone }: { onDone(): void }) {
  const { f, set, setF, errors, busy, error, submit } = useSourceForm()
  const readOnly = useLibrary((s) => s.readOnly)
  // The repo the user already accepted a warning for; a different repo is checked again.
  const [accepted, setAccepted] = useState('')
  const [warn, setWarn] = useState('')
  // Nothing to open yet: a new browser store, Gist or snippet starts from the current library.
  const canOpen = !(f.kind === 'idb' || (f.kind === 'gist' && f.gistMode === 'new') || (f.kind === 'gitlab-snippet' && !f.snippetId.trim()))
  const repoKey = `${f.owner.trim()}/${f.repo.trim()}`

  const { guard, dialog } = useSwitchGuard()
  const act = (mode: 'open' | 'save', plainOk = false, leave = false) =>
    submit(async (form) => {
      const d = toDraft(form)
      setWarn('')
      if (mode === 'save' && !plainOk && accepted !== repoKey) {
        const risk = await repoRisk(d.cfg, d.token)
        if (risk) return setWarn(risk)
      }
      if (mode === 'open') await openDraft(d, undefined, leave)
      else await saveDraftHere(d)
      toast.success(mode === 'open' ? `Opened ${d.cfg.name}.` : `Saved the library to ${d.cfg.name}.`)
      setF(emptyForm)
      onDone()
    })

  return (
    <section aria-labelledby="src-add" className="src-add">
      <h3 id="src-add" className="cap">Add a source</h3>
      <form className="stack" noValidate onSubmit={(e) => (e.preventDefault(), void act('save'))}>
        <div className="field">
          <label htmlFor="src-kind">Kind</label>
          <select id="src-kind" value={f.kind} title="Where the linkr.yaml lives" onChange={(e) => (setF({ ...emptyForm, kind: e.target.value as AddKind }), setWarn(''))} aria-describedby="src-kind-n">
            {ADD_KINDS.map((k) => (
              <option key={k} value={k}>{KIND_LABEL[k]}</option>
            ))}
          </select>
          <small id="src-kind-n">Where the linkr.yaml lives. Tokens stay on this device.</small>
        </div>
        <Field label="Name" value={f.name} onChange={set('name')} hint="Optional. How this source appears in the list." />
        <KindFields f={f} set={set} errors={errors} />
        <EncryptFields f={f} set={set} errors={errors} />
        {warn && (
          <RepoWarning
            text={warn}
            onEncrypt={() => (set('encrypt')(true), setWarn(''))}
            onPlain={() => (setAccepted(repoKey), void act('save', true))}
          />
        )}
        {error && <p className="form-err" role="alert">{error}</p>}
        <div className="form-acts">
          {f.kind !== 'url' && (
            <button type="submit" className="btn pri" disabled={busy || readOnly} title={readOnly ? 'This library is read-only' : 'Write the current library to this source and use it from now on (Enter)'}>
              Save library here
            </button>
          )}
          {canOpen && (
            <button type="button" className="btn" disabled={busy} title="Open what this source holds. It replaces what is shown now." onClick={() => guard((leave) => void act('open', false, leave))}>
              Open it
            </button>
          )}
        </div>
      </form>
      {dialog}
    </section>
  )
}
