import { useState, type FormEvent } from 'react'
import { Check, Field } from './Sheet'
import { canEncrypt, emptyForm, GIST_WARNING, hasErrors, MIN_PASS, passErrors, TOKEN_HINT, validate, type AddKind, type FormErrors, type SourceForm } from './sourceForm'

/** Form state, validation shown after the first submit, and a busy/error wrapper for the async action. */
export function useSourceForm(init: Partial<SourceForm> = {}) {
  const [f, setF] = useState<SourceForm>({ ...emptyForm, ...init })
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = <K extends keyof SourceForm>(k: K) => (v: SourceForm[K]) => setF((p) => ({ ...p, [k]: v }))
  const all = validate(f)
  const submit = async (act: (f: SourceForm) => Promise<void>) => {
    setTried(true)
    if (hasErrors(all)) return
    setBusy(true)
    setError('')
    try {
      await act(f)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return { f, set, setF, errors: tried ? all : {}, busy, error, setError, submit }
}

interface Props {
  f: SourceForm
  set: <K extends keyof SourceForm>(k: K) => (v: SourceForm[K]) => void
  /** Shown only after a submit attempt. */
  errors: FormErrors
}

const PATH_STYLE = 'On: host/bucket/key, for MinIO and Ceph. Off: bucket.host/key, for AWS.'
const TOKEN_LABEL = (k: AddKind) => (k === 's3' ? 'Secret access key' : k.startsWith('gitlab') ? 'GitLab token' : 'GitHub token')

/** "Encrypt this source": a checkbox that reveals the passphrase, typed twice. */
export function EncryptFields({ f, set, errors }: Props) {
  if (!canEncrypt(f.kind)) return null
  return (
    <div className="enc">
      <Check
        label="Encrypt this source"
        hint="Encrypt the file with a passphrase before it leaves this device"
        checked={f.encrypt}
        onChange={(on) => {
          set('encrypt')(on)
          // never keep a passphrase the user backed out of
          if (!on) {
            set('pass')('')
            set('pass2')('')
          }
        }}
      />
      {f.encrypt && (
        <>
          <p className="note">If you lose this passphrase, your bookmarks cannot be recovered.</p>
          <Field label="Passphrase" type="password" value={f.pass} onChange={set('pass')} error={errors.pass} hint={`At least ${MIN_PASS} characters. A short sentence works well.`} />
          <Field label="Repeat passphrase" type="password" value={f.pass2} onChange={set('pass2')} error={errors.pass2} hint="Type it again to rule out typos." />
        </>
      )}
    </div>
  )
}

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
      <p className="note warn">If you lose this passphrase, your bookmarks cannot be recovered.</p>
      <Field label="Passphrase" type="password" value={f.pass} onChange={(v) => setF((p) => ({ ...p, pass: v }))} error={errors.pass} hint={`At least ${MIN_PASS} characters.`} />
      <Field label="Repeat passphrase" type="password" value={f.pass2} onChange={(v) => setF((p) => ({ ...p, pass2: v }))} error={errors.pass2} hint="Type it again to rule out typos." />
      {error && <p className="form-err" role="alert">{error}</p>}
      <div className="form-acts">
        <button type="submit" className="btn pri" disabled={busy} title="Encrypt with this passphrase and save now (Enter)">
          {busy ? 'Saving…' : submit}
        </button>
      </div>
    </form>
  )
}

/** The fields one storage kind needs. */
export function KindFields({ f, set, errors }: Props) {
  const k = f.kind
  const token = TOKEN_HINT[k] && (
    <Field key={k} label={TOKEN_LABEL(k)} type="password" value={f.token} onChange={set('token')} error={errors.token} hint={TOKEN_HINT[k]} mono />
  )
  const host = k.startsWith('gitlab') && (
    <Field label="GitLab address" type="url" value={f.host} onChange={set('host')} error={errors.host} hint="https://gitlab.com, or your own GitLab over https." mono />
  )
  const s3 = k === 's3' && (
    <>
      <Field label="Endpoint" type="url" value={f.endpoint} onChange={set('endpoint')} error={errors.endpoint} hint="Your S3 or MinIO address over https, like https://minio.example.com or https://s3.eu-west-1.amazonaws.com." mono />
      <div className="field-row">
        <Field label="Bucket" value={f.bucket} onChange={set('bucket')} error={errors.bucket} mono />
        <Field label="Object key" value={f.s3Key} onChange={set('s3Key')} error={errors.s3Key} hint="Created on first save if missing." mono />
      </div>
      <Field label="Region" value={f.region} onChange={set('region')} hint="us-east-1 works for most MinIO and Ceph setups." mono />
      <Check label="Path-style URLs" hint={PATH_STYLE} checked={f.pathStyle} onChange={set('pathStyle')} />
      <p className="note">{PATH_STYLE}</p>
      <Field label="Access key ID" value={f.accessKeyId} onChange={set('accessKeyId')} error={errors.accessKeyId} hint="Use a key limited to this one object. Stored only on this device." mono />
    </>
  )
  const fileAt = (k === 'github-file' || k === 'gitlab-file') && (
    <div className="field-row">
      <Field label="File path" value={f.path} onChange={set('path')} error={errors.path} hint="Created on first save if missing." mono />
      <Field label="Branch" value={f.branch} onChange={set('branch')} error={errors.branch} mono />
    </div>
  )
  return (
    <>
      {host}
      {s3}
      {token}
      {k === 's3' && (
        <p className="note">
          The bucket must allow this site in its CORS rules and expose the ETag header. See <a href="#/help/storage-s3">S3 storage help</a>.
        </p>
      )}
      {k === 'gist' && (
        <>
          <p className="note warn">{GIST_WARNING}</p>
          <fieldset className="radios">
            <legend className="sr-only">Gist</legend>
            <label className="check" title="Create a new secret Gist in your account for this library">
              <input type="radio" name="gist-mode" checked={f.gistMode === 'new'} onChange={() => set('gistMode')('new')} />
              Create new secret Gist
            </label>
            <label className="check" title="Use a Gist that already holds a linkr.yaml">
              <input type="radio" name="gist-mode" checked={f.gistMode === 'existing'} onChange={() => set('gistMode')('existing')} />
              Use an existing Gist
            </label>
          </fieldset>
          {f.gistMode === 'existing' && (
            <Field label="Gist ID" value={f.gistId} onChange={set('gistId')} error={errors.gistId} hint="The last part of the Gist’s link. Pasting the whole link works too." mono />
          )}
        </>
      )}
      {k === 'github-file' && (
        <div className="field-row">
          <Field label="Owner" value={f.owner} onChange={set('owner')} error={errors.owner} hint="User or organization." mono />
          <Field label="Repository" value={f.repo} onChange={set('repo')} error={errors.repo} mono />
        </div>
      )}
      {k === 'gitlab-snippet' && (
        <Field label="Snippet ID" value={f.snippetId} onChange={set('snippetId')} hint="Leave blank to create a new private snippet." mono />
      )}
      {k === 'gitlab-file' && (
        <Field label="Project" value={f.projectId} onChange={set('projectId')} error={errors.projectId} hint="Project ID or path, like group/project." mono />
      )}
      {fileAt}
      {k === 'url' && (
        <Field label="URL" type="url" value={f.url} onChange={set('url')} error={errors.url} hint="A linkr.yaml anyone can read. Opens read-only." placeholder="https://example.com/linkr.yaml" mono />
      )}
    </>
  )
}
