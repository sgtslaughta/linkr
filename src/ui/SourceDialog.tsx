import { useState, type FormEvent } from 'react'
import { Lock } from 'lucide-react'
import { activate, encryptActive, forget, KIND_LABEL, openDraft, saveDraftHere, useSources } from '../storage/connect'
import { isPublicRepo } from '../storage/github'
import type { SourceConfig } from '../storage/types'
import { useLibrary } from '../store/library'
import { Dialog } from './kit/Dialog'
import { EmptyState } from './kit/EmptyState'
import { toast } from './kit/toast'
import { EncryptFields, KindFields, useSourceForm } from './SourceFields'
import { Field } from './Sheet'
import { emptyForm, MIN_PASS, passErrors, hasErrors, toDraft, type AddKind } from './sourceForm'

const ADD_KINDS: AddKind[] = ['gist', 'github-file', 'gitlab-snippet', 'gitlab-file', 'idb', 'url']
const PUBLIC = 'This repo is public. Anyone can read your bookmarks. Encrypt first?'
const where = (s: SourceConfig) =>
  'url' in s ? s.url : 'gistId' in s ? `gist ${s.gistId}` : 'repo' in s ? `${s.owner}/${s.repo}/${s.path}` : 'snippetId' in s ? `${s.host} snippet ${s.snippetId}` : 'projectId' in s ? `${s.host} ${s.projectId}/${s.path}` : 'this device only'

/** List, switch, remove, encrypt and add sources; "Save library here" writes the current library to one. */
export function SourceDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  return (
    <Dialog open={open} wide title="Sources" onClose={onClose}>
      <SourceList onDone={onClose} />
      <AddSource onDone={onClose} />
    </Dialog>
  )
}

function SourceList({ onDone }: { onDone(): void }) {
  const { sources, activeId } = useSources()
  const readOnly = useLibrary((s) => s.readOnly)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [encrypting, setEncrypting] = useState(false)
  const run = async (act: () => Promise<void>, msg: string) => {
    try {
      await act()
      toast(msg)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e))
    }
  }
  if (!sources.length) return <EmptyState level={3} title="No sources yet" helper="Add one below. Your library is saved there and synced from there." />
  return (
    <section aria-labelledby="src-saved">
      <h3 id="src-saved" className="cap">Saved on this device</h3>
      <ul className="srcs">
        {sources.map((s) => {
          const active = s.id === activeId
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
              {confirm === s.id ? (
                <div className="src-a" role="group" aria-label={`Remove ${s.name}?`}>
                  <span className="src-q">Forget it here? The file itself stays.</span>
                  <button type="button" className="btn danger" title="Forget this source and its token on this device" onClick={() => void run(() => forget(s.id), `Removed ${s.name} from this device.`)}>
                    Remove
                  </button>
                  <button type="button" className="btn" title="Keep this source" onClick={() => setConfirm(null)}>
                    Keep
                  </button>
                </div>
              ) : (
                <div className="src-a">
                  {!active && (
                    <button type="button" className="btn" title="Open this source. Its contents replace what is shown now." onClick={() => void run(async () => { await activate(s); onDone() }, `Switched to ${s.name}.`)}>
                      Switch
                    </button>
                  )}
                  {!active && s.kind !== 'url' && (
                    <button type="button" className="btn" disabled={readOnly} title={readOnly ? 'This library is read-only' : `Write the current library to ${s.name}, replacing what it holds`} onClick={() => void run(async () => { await saveDraftHere({ cfg: s }); onDone() }, `Saved to ${s.name}.`)}>
                      Save here
                    </button>
                  )}
                  {active && !s.encrypted && s.kind !== 'url' && (
                    <button type="button" className="btn" aria-expanded={encrypting} title="Encrypt this source with a passphrase" onClick={() => setEncrypting((x) => !x)}>
                      Encrypt…
                    </button>
                  )}
                  <button type="button" className="btn" title={`Forget ${s.name} on this device`} onClick={() => setConfirm(s.id)}>
                    Remove
                  </button>
                </div>
              )}
              {active && encrypting && <EncryptActive onDone={() => setEncrypting(false)} />}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function EncryptActive({ onDone }: { onDone(): void }) {
  const [f, setF] = useState({ pass: '', pass2: '' })
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')
  const errors = tried ? passErrors(f) : {}
  const go = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (hasErrors(passErrors(f))) return
    try {
      await encryptActive(f.pass)
      toast('This source is now encrypted.')
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  return (
    <form className="src-enc stack" onSubmit={go} noValidate>
      <p className="note warn">If you lose this passphrase, your bookmarks cannot be recovered.</p>
      <Field label="Passphrase" type="password" value={f.pass} onChange={(v) => setF((p) => ({ ...p, pass: v }))} error={errors.pass} hint={`At least ${MIN_PASS} characters.`} />
      <Field label="Repeat passphrase" type="password" value={f.pass2} onChange={(v) => setF((p) => ({ ...p, pass2: v }))} error={errors.pass2} />
      {error && <p className="form-err" role="alert">{error}</p>}
      <div className="form-acts">
        <button type="submit" className="btn pri" title="Encrypt and save now (Enter)">Encrypt and save</button>
      </div>
    </form>
  )
}

function AddSource({ onDone }: { onDone(): void }) {
  const { f, set, setF, errors, busy, error, submit } = useSourceForm()
  const readOnly = useLibrary((s) => s.readOnly)
  const [warned, setWarned] = useState(false)
  const [publicRepo, setPublicRepo] = useState(false)
  // Nothing to open yet: a new browser store, Gist or snippet starts from the current library.
  const canOpen = !(f.kind === 'idb' || (f.kind === 'gist' && f.gistMode === 'new') || (f.kind === 'gitlab-snippet' && !f.snippetId.trim()))

  const act = (mode: 'open' | 'save') =>
    submit(async (form) => {
      if (mode === 'save' && form.kind === 'github-file' && !form.encrypt && !warned) {
        const pub = await isPublicRepo(form.owner.trim(), form.repo.trim(), form.token.trim()).catch(() => false)
        setWarned(true)
        if (pub) return setPublicRepo(true)
      }
      const d = toDraft(form)
      if (mode === 'open') await openDraft(d)
      else await saveDraftHere(d)
      toast(mode === 'open' ? `Opened ${d.cfg.name}.` : `Saved the library to ${d.cfg.name}.`)
      setF(emptyForm)
      onDone()
    })

  return (
    <section aria-labelledby="src-add" className="src-add">
      <h3 id="src-add" className="cap">Add a source</h3>
      <form className="stack" noValidate onSubmit={(e) => (e.preventDefault(), void act('save'))}>
        <div className="field">
          <label htmlFor="src-kind">Kind</label>
          <select id="src-kind" value={f.kind} onChange={(e) => (setF({ ...emptyForm, kind: e.target.value as AddKind }), setWarned(false), setPublicRepo(false))} aria-describedby="src-kind-n">
            {ADD_KINDS.map((k) => (
              <option key={k} value={k}>{KIND_LABEL[k]}</option>
            ))}
          </select>
          <small id="src-kind-n">Where the linkr.yaml lives. Tokens stay on this device.</small>
        </div>
        <Field label="Name" value={f.name} onChange={set('name')} hint="Optional. How this source appears in the list." />
        <KindFields f={f} set={set} errors={errors} />
        <EncryptFields f={f} set={set} errors={errors} />
        {publicRepo && (
          <div className="warn-box" role="alert">
            <p>{PUBLIC}</p>
            <div className="form-acts">
              <button type="button" className="btn pri" title="Turn on encryption for this source" onClick={() => (set('encrypt')(true), setPublicRepo(false))}>
                Encrypt first
              </button>
              <button type="button" className="btn" title="Save without encryption. Anyone can read it." onClick={() => (setPublicRepo(false), void act('save'))}>
                Save unencrypted
              </button>
            </div>
          </div>
        )}
        {error && <p className="form-err" role="alert">{error}</p>}
        <div className="form-acts">
          {f.kind !== 'url' && (
            <button type="submit" className="btn pri" disabled={busy || readOnly} title={readOnly ? 'This library is read-only' : 'Write the current library to this source and use it from now on (Enter)'}>
              Save library here
            </button>
          )}
          {canOpen && (
            <button type="button" className="btn" disabled={busy} title="Open what this source holds. It replaces what is shown now." onClick={() => void act('open')}>
              Open it
            </button>
          )}
        </div>
      </form>
    </section>
  )
}
