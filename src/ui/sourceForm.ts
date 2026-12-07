import { newId, type Draft } from '../storage/connect'
import { packS3Creds, S3_DEFAULTS } from '../storage/s3'
import type { SourceConfig } from '../storage/types'
import { gistIdOf, validateGistId, validateGithubToken, validateGitlabToken, validateHost, validatePassphrase, type Check } from '../model/validate'

export { gistIdOf }

/** Kinds the setup wizard offers (a file is picked, not typed: its handle or text travels beside the form). */
export type AddKind = SourceConfig['kind']

export const emptyForm = {
  kind: 'gist' as AddKind,
  name: '',
  token: '',
  gistMode: 'new' as 'new' | 'existing',
  gistId: '',
  owner: '',
  repo: '',
  path: 'linkr.yaml',
  branch: 'main',
  host: 'https://gitlab.com',
  snippetId: '',
  projectId: '',
  url: '',
  endpoint: '',
  bucket: '',
  s3Key: S3_DEFAULTS.key,
  region: S3_DEFAULTS.region,
  pathStyle: S3_DEFAULTS.pathStyle,
  accessKeyId: '',
  encrypt: false,
  pass: '',
  pass2: '',
}
export type SourceForm = typeof emptyForm
export type FormErrors = Partial<Record<keyof SourceForm, string>>

export const MIN_PASS = 8
export const GIST_WARNING =
  'Secret Gists are unlisted, not private: anyone with the link can read them. Turn on encryption to keep links private.'
export const TOKEN_HINT: Partial<Record<AddKind, string>> = {
  gist: 'A fine-grained token with Gists: Read and write (or a classic one with the gist scope). Stored only on this device and sent only to api.github.com.',
  'github-file': 'Needs read and write access to this repo’s contents. Stored only on this device.',
  'gitlab-snippet': 'Needs the api scope. Stored only on this device and sent only to your GitLab host.',
  'gitlab-file': 'Needs the api scope. Stored only on this device and sent only to your GitLab host.',
  s3: 'Stored only on this device. Used to sign requests; never sent itself.',
}
export const needsToken = (k: AddKind) => k in TOKEN_HINT
export const canEncrypt = (k: AddKind) => k !== 'url' && k !== 'file'

const req = (v: string, msg: string) => (v.trim() ? '' : msg)

/** The token field's verdict by kind (S3's secret key is only required). */
export const tokenCheck = (k: AddKind, v: string): Check =>
  k === 's3' ? (v.trim() ? {} : { error: 'Paste the secret access key. It stays on this device.' }) : k.startsWith('gitlab') ? validateGitlabToken(v) : validateGithubToken(v)

export function passErrors(f: Pick<SourceForm, 'pass' | 'pass2'>): FormErrors {
  return {
    pass: f.pass.length < MIN_PASS ? `Use at least ${MIN_PASS} characters.` : '',
    pass2: validatePassphrase(f.pass, f.pass2).error ?? '',
  }
}

export function validate(f: SourceForm): FormErrors {
  const e: FormErrors = {}
  if (needsToken(f.kind)) e.token = tokenCheck(f.kind, f.token).error ?? ''
  if (f.kind === 'gist' && f.gistMode === 'existing') e.gistId = validateGistId(f.gistId).error ?? ''
  if (f.kind === 'github-file') {
    e.owner = req(f.owner, 'Enter the user or organization that owns the repo.')
    e.repo = req(f.repo, 'Enter the repository name.')
  }
  if (f.kind === 'github-file' || f.kind === 'gitlab-file') {
    e.path = req(f.path, 'Enter the file path, like linkr.yaml.')
    e.branch = req(f.branch, 'Enter a branch, like main.')
  }
  if (f.kind.startsWith('gitlab')) e.host = req(f.host, 'Enter the GitLab address.') || (validateHost(f.host).error ?? '')
  if (f.kind === 'gitlab-file') e.projectId = req(f.projectId, 'Enter the project ID or path, like group/project.')
  if (f.kind === 's3') {
    e.endpoint = req(f.endpoint, 'Enter the S3 endpoint, like https://minio.example.com.') || (validateHost(f.endpoint).error ?? '')
    e.bucket = req(f.bucket, 'Enter the bucket name.')
    // the URL parser collapses . and .. segments, which would address another object
    e.s3Key = req(f.s3Key, 'Enter the object key, like linkr.yaml.') ||
      (f.s3Key.trim().split('/').some((p) => p === '.' || p === '..') ? 'Remove . and .. parts from the object key.' : '')
    e.accessKeyId = req(f.accessKeyId, 'Paste the access key ID. It stays on this device.')
  }
  if (f.kind === 'url') e.url = req(f.url, 'Enter the address of a linkr.yaml file.') || (validateHost(f.url).error ?? '')
  if (f.encrypt && canEncrypt(f.kind)) Object.assign(e, passErrors(f))
  return e
}

export const hasErrors = (e: FormErrors) => Object.values(e).some(Boolean)

const DEFAULT_NAME: Record<AddKind, (f: SourceForm) => string> = {
  idb: () => 'This browser',
  file: () => 'Local file',
  url: (f) => (URL.canParse(f.url.trim()) ? new URL(f.url.trim()).host : 'URL'),
  gist: () => 'GitHub Gist',
  'github-file': (f) => `${f.owner.trim()}/${f.repo.trim()}`,
  'gitlab-snippet': () => 'GitLab snippet',
  'gitlab-file': (f) => `GitLab ${f.projectId.trim()}`,
  s3: (f) => `S3 ${f.bucket.trim()}`,
}

/** Build a Draft from a valid form. */
export function toDraft(f: SourceForm): Draft {
  const t = (s: string) => s.trim()
  const base = { id: newId(), name: t(f.name) || DEFAULT_NAME[f.kind](f), encrypted: (f.encrypt && canEncrypt(f.kind)) || undefined }
  const host = t(f.host).replace(/\/+$/, '')
  const cfgs: Record<AddKind, () => SourceConfig> = {
    idb: () => ({ ...base, kind: 'idb' }),
    file: () => ({ ...base, kind: 'file' }),
    url: () => ({ ...base, kind: 'url', url: t(f.url) }),
    gist: () => ({ ...base, kind: 'gist', gistId: f.gistMode === 'new' ? '' : gistIdOf(f.gistId) }),
    'github-file': () => ({ ...base, kind: 'github-file', owner: t(f.owner), repo: t(f.repo), path: t(f.path), branch: t(f.branch) }),
    'gitlab-snippet': () => ({ ...base, kind: 'gitlab-snippet', host, snippetId: t(f.snippetId) }),
    'gitlab-file': () => ({ ...base, kind: 'gitlab-file', host, projectId: t(f.projectId), path: t(f.path), branch: t(f.branch) }),
    s3: () => ({
      ...base,
      kind: 's3',
      endpoint: t(f.endpoint).replace(/\/+$/, ''),
      bucket: t(f.bucket),
      key: t(f.s3Key).replace(/^\/+/, ''),
      region: t(f.region) || S3_DEFAULTS.region,
      pathStyle: f.pathStyle,
    }),
  }
  return {
    cfg: cfgs[f.kind](),
    token: f.kind === 's3' ? packS3Creds(t(f.accessKeyId), t(f.token)) : needsToken(f.kind) ? t(f.token) : undefined,
    passphrase: base.encrypted ? f.pass : undefined,
  }
}
