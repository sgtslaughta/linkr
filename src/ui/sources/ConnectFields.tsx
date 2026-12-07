import { useId, useRef, useState } from 'react'
import { supportsFileAccess, type FileHandle } from '../../storage/file'
import { TOKEN_HOWTO } from '../../storage/writeProbe'
import { Segmented } from '../kit/Choice'
import { SecretField } from '../kit/SecretField'
import { Switch } from '../kit/Switch'
import { MAX_IMPORT_BYTES, TOO_BIG } from '../importPreview'
import { Field } from '../Sheet'
import { canEncrypt, GIST_WARNING, MIN_PASS, TOKEN_HINT, tokenCheck, type AddKind, type FormErrors, type SourceForm } from '../sourceForm'
import { MEMORY_PASS } from './CheckRows'
import { showYamlPicker } from './pickFile'
import { validateGistId, validateHost, validatePassphrase } from '../../model/validate'
import { Tooltip } from '../tooltip/Tooltip'

export interface Props {
  f: SourceForm
  set: <K extends keyof SourceForm>(k: K) => (v: SourceForm[K]) => void
  /** Shown only after a Continue attempt. */
  errors: FormErrors
}

const PATH_STYLE = 'On: host/bucket/key, for MinIO and Ceph. Off: bucket.host/key, for AWS.'
/** Format hints for secret fields (Q14): what the value looks like, never an example secret. */
const TOKEN_FORMAT: Partial<Record<AddKind, string>> = {
  gist: 'github_pat_… or ghp_…', 'github-file': 'github_pat_…', 'gitlab-file': 'glpat-…', 'gitlab-snippet': 'glpat-…', s3: '40-character secret key',
}
const TOKEN_LABEL = (k: AddKind) => (k === 's3' ? 'Secret access key' : k.startsWith('gitlab') ? 'GitLab token' : 'GitHub token')

/** A rough strength hint: length matters most, a sentence works well. */
export function strength(p: string): string {
  if (p.length < MIN_PASS) return `Too short: use at least ${MIN_PASS} characters.`
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^\w\s]/, /\s/].filter((r) => r.test(p)).length
  if (p.length >= 16 || (p.length >= 12 && kinds >= 3)) return 'Strength: strong.'
  return p.length >= 12 || kinds >= 3 ? 'Strength: fair. Longer is better.' : 'Strength: weak. Try a short sentence.'
}

/** "Encrypt this source": a switch that reveals the passphrase, typed twice, with a strength hint. */
export function EncryptFields({ f, set, errors }: Props) {
  if (!canEncrypt(f.kind)) return null
  return (
    <div className="enc">
      <Switch
        label="Encrypt this source"
        desc="Encrypt the file with a passphrase before it leaves this device. If you lose the passphrase, your links can’t be recovered."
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
      {f.kind === 'gist' && <p className="note warn">{GIST_WARNING}</p>}
      {f.encrypt && (
        <>
          <SecretField key="p1" label="Passphrase" initial={f.pass} onChange={set('pass')} error={errors.pass} check={f.pass.length >= MIN_PASS ? validatePassphrase(f.pass) : undefined} keepHint placeholder="A few unrelated words work well" hint={`${f.pass ? strength(f.pass) : `At least ${MIN_PASS} characters. A short sentence works well.`} ${MEMORY_PASS}`} stored={false} />
          <SecretField key="p2" label="Repeat passphrase" initial={f.pass2} onChange={set('pass2')} error={errors.pass2} hint="Type it again to rule out typos." placeholder="The same passphrase again" stored={false} />
        </>
      )}
    </div>
  )
}

export interface Picked {
  name: string
  handle?: FileHandle
  /** Without File System Access: the file's text, opened as a browser copy. */
  text?: string
  created?: boolean
}
/** "Choose file…" / "Create new file…" (File System Access when the browser has it), showing the picked name. */
export function FilePick({ picked, onPick, error }: { picked: Picked | null; onPick(p: Picked): void; error?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [err, setErr] = useState('')
  const fs = supportsFileAccess()
  const id = useId()
  const call = async (name: 'showOpenFilePicker' | 'showSaveFilePicker', created: boolean) => {
    setErr('')
    try {
      const h = await showYamlPicker(name, created)
      if (h) onPick({ name: h.name, handle: h, created })
    } catch {
      setErr('Could not use that file. Try again, or choose another.')
    }
  }
  const read = async (file: File) => {
    if (file.size > MAX_IMPORT_BYTES) return setErr(TOO_BIG)
    onPick({ name: file.name, text: await file.text() })
  }
  const msg = err || error
  return (
    <div className="field">
      <span className="lbl-like" id={id}>
        File
      </span>
      <div className="form-acts" role="group" aria-labelledby={id}>
        <Tooltip label="Pick a linkr.yaml from this computer">
          <button type="button" className="btn" onClick={() => (fs ? void call('showOpenFilePicker', false) : input.current?.click())}>
            Choose file…
          </button>
        </Tooltip>
        {fs ? (
          <Tooltip label="Make a new, empty linkr.yaml where you choose">
            <button type="button" className="btn" onClick={() => void call('showSaveFilePicker', true)}>
              Create new file…
            </button>
          </Tooltip>
        ) : (
          <Tooltip label="Start a new linkr.yaml, downloaded on each save">
            <button type="button" className="btn" onClick={() => onPick({ name: 'linkr.yaml', text: '', created: true })}>
              Start an empty library
            </button>
          </Tooltip>
        )}
        <input ref={input} type="file" accept=".yaml,.yml" hidden onChange={(e) => e.target.files?.[0] && void read(e.target.files[0])} />
      </div>
      {!fs && <p className="note">To save straight into a folder you choose, open Linkr in Chrome or Edge.</p>}
      <small className={msg ? 'err' : undefined} role={msg ? 'alert' : 'status'}>
        {msg || (picked ? `${picked.created && !picked.handle ? 'New library: linkr.yaml downloads now, and again each time you save. Your browser asks where if it’s set to.' : `${picked.created ? 'New file' : 'Chosen'}: ${picked.name}`}` : fs ? 'Changes save back to the same file.' : 'Opens as a copy in this browser; the original is not changed.')}
      </small>
    </div>
  )
}

/** Where to make a token for this kind (a link the user follows; nothing is fetched). */
export function tokenPage(k: AddKind, host: string): string | null {
  if (k === 'gist' || k === 'github-file') return 'https://github.com/settings/personal-access-tokens/new'
  if (!k.startsWith('gitlab')) return null
  try {
    const u = new URL(host.trim() || 'https://gitlab.com')
    return u.protocol === 'https:' ? `${u.origin}/-/user_settings/personal_access_tokens` : null
  } catch {
    return null
  }
}

/** The fields one storage kind needs, all kit controls. */
export function KindFields({ f, set, errors }: Props) {
  const k = f.kind
  const token = TOKEN_HINT[k] && (
    <SecretField key={`t-${k}`} label={TOKEN_LABEL(k)} initial={f.token} onChange={set('token')} check={tokenCheck(k, f.token)} hint={TOKEN_HINT[k]} placeholder={TOKEN_FORMAT[k]} />
  )
  const page = tokenPage(k, f.host)
  const howto = TOKEN_HOWTO[k] && (
    <p className="note">
      How to make one: {TOKEN_HOWTO[k]}
      {page && <> <a href={page} target="_blank" rel="noreferrer">Open the token page</a></>}
    </p>
  )
  return (
    <>
      {k.startsWith('gitlab') && <Field label="GitLab address" type="url" value={f.host} onChange={set('host')} check={f.host.trim() ? validateHost(f.host) : { error: errors.host }} hint="https://gitlab.com, or your own GitLab over https." placeholder="https://gitlab.com" mono />}
      {k === 's3' && (
        <>
          <Field label="Endpoint" type="url" value={f.endpoint} onChange={set('endpoint')} check={f.endpoint.trim() ? validateHost(f.endpoint) : { error: errors.endpoint }} hint="Your S3 or MinIO address over https, like https://minio.example.com or https://s3.eu-west-1.amazonaws.com." placeholder="https://minio.example.com" mono />
          <div className="field-row">
            <Field label="Bucket" value={f.bucket} onChange={set('bucket')} error={errors.bucket} placeholder="team-links" mono />
            <Field label="Object key" value={f.s3Key} onChange={set('s3Key')} error={errors.s3Key} hint="Created on finish if missing." placeholder="linkr.yaml" mono />
          </div>
          <Field label="Region" value={f.region} onChange={set('region')} hint="us-east-1 works for most MinIO and Ceph setups." placeholder="us-east-1" mono />
          <Switch label="Path-style URLs" desc={PATH_STYLE} checked={f.pathStyle} onChange={set('pathStyle')} />
          <Field label="Access key ID" value={f.accessKeyId} onChange={set('accessKeyId')} error={errors.accessKeyId} hint="Use a key limited to this one object. Stored only on this device." placeholder="AKIA…" mono />
        </>
      )}
      {k === 'gist' && (
        <div className="field">
          <span className="lbl-like">Gist</span>
          <Segmented
            label="Gist"
            value={f.gistMode}
            onChange={set('gistMode')}
            options={[
              { value: 'new', label: 'Create a new secret Gist', title: 'Create a new secret Gist in your account for this library' },
              { value: 'existing', label: 'Use an existing Gist', title: 'Use a Gist that already holds a linkr.yaml' },
            ]}
          />
        </div>
      )}
      {k === 'gist' && f.gistMode === 'existing' && (
        <Field label="Gist ID" value={f.gistId} onChange={set('gistId')} check={validateGistId(f.gistId)} hint="The last part of the Gist’s link. Pasting the whole link works too." placeholder="https://gist.github.com/octocat/1f2e…" mono />
      )}
      {k === 'github-file' && (
        <div className="field-row">
          <Field label="Owner" value={f.owner} onChange={set('owner')} error={errors.owner} hint="User or organization." placeholder="octocat" mono />
          <Field label="Repository" value={f.repo} onChange={set('repo')} error={errors.repo} hint="It must already exist; it can be private." placeholder="bookmarks" mono />
        </div>
      )}
      {k === 'gitlab-snippet' && <Field label="Snippet ID" value={f.snippetId} onChange={set('snippetId')} hint="Leave blank to create a new private snippet." placeholder="Blank: a new private snippet" mono />}
      {k === 'gitlab-file' && <Field label="Project ID or path" value={f.projectId} onChange={set('projectId')} error={errors.projectId} hint="The number on the project’s overview page, or its path, like group/project. It must already exist." placeholder="group/project" mono />}
      {(k === 'github-file' || k === 'gitlab-file') && (
        <div className="field-row">
          <Field label="File path" value={f.path} onChange={set('path')} error={errors.path} hint="Created on finish if missing." placeholder="linkr.yaml" mono />
          <Field label="Branch" value={f.branch} onChange={set('branch')} error={errors.branch} placeholder="main" mono />
        </div>
      )}
      {token}
      {howto}
      {k === 's3' && (
        <p className="note">
          The bucket must allow this site in its CORS rules (GET, PUT, HEAD) and expose the ETag header. See <a href="#/help/storage-s3">S3 storage help</a>.
        </p>
      )}
      {k === 'url' && <Field label="URL" type="url" value={f.url} onChange={set('url')} check={f.url.trim() ? validateHost(f.url) : { error: errors.url }} hint="A linkr.yaml anyone can read. Opens read-only." placeholder="https://example.com/linkr.yaml" mono />}
    </>
  )
}
