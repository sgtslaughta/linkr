import { create } from 'zustand'
import { del, get, set } from 'idb-keyval'
import { encrypt, forgetKeys, isEncrypted } from '../crypto/crypto'
import { emptyCollection, type Collection } from '../model/types'
import { parseCollection, serializeCollection } from '../model/yaml'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { createGist, isPublicRepo } from './github'
import { createSnippet, secureHost } from './gitlab'
import { FILE_LABEL, downloadYaml, setFileHandle, type FileHandle } from './file'
import { idbAdapter } from './local'
import { createAdapter } from './registry'
import { CORS_HINT } from './s3'
import { getActive, getToken, listSources, NEED_PASSPHRASE, removeSource, saveSource, setActive, setToken, writeCache } from './sources'
import { closeSession, encryptSession, flush, keepEdits, openSource, saveTo, sessionEncrypted } from './sync'
import { StorageError, type SourceConfig } from './types'

/** Saved sources and which one is active, mirrored from IndexedDB for the UI. */
export const useSources = create<{ ready: boolean; sources: SourceConfig[]; activeId: string | null; sample: boolean }>(() => ({
  ready: false,
  sources: [],
  activeId: null,
  /** The sample is still in the store: a chosen source's library hasn't loaded yet. */
  sample: false,
}))

export const KIND_LABEL: Record<SourceConfig['kind'], string> = {
  idb: 'Browser storage',
  file: FILE_LABEL(),
  url: 'URL, read-only',
  gist: 'GitHub Gist',
  'github-file': 'GitHub repo file',
  'gitlab-snippet': 'GitLab snippet',
  'gitlab-file': 'GitLab repo file',
  s3: 'S3 / S3-compatible',
}

/** Passphrases for this session only. Persisted solely when the user ticks "Remember on this device". */
const passes = new Map<string, string>()
const lib = () => useLibrary.getState()
export const newId = () => `s_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`

async function refresh() {
  const [sources, activeId] = await Promise.all([listSources(), getActive()])
  useSources.setState({ ready: true, sources, activeId: sources.some((s) => s.id === activeId) ? activeId : null })
}

export const activeSource = () => {
  const { sources, activeId } = useSources.getState()
  return sources.find((s) => s.id === activeId) ?? null
}

const passFor = async (id: string) => passes.get(id) ?? (await get<string>(`pass:${id}`))

/** No source yet → the labeled sample: an editable sandbox in memory. No session exists, so nothing is ever saved or cached. */
function showSample() {
  lib().load(structuredClone(SAMPLE))
  lib().select({ groupId: null, linkId: null })
  lib().setStatus('idle')
  useSources.setState({ sample: true })
  // Cleared by the next library loaded over it (a load swaps the collection without bumping rev; edits and undo do).
  const off = useLibrary.subscribe((s, prev) => {
    if (s.collection === prev.collection || s.rev !== prev.rev) return
    useSources.setState({ sample: false })
    off()
  })
}

/** Record that `cfg` is encrypted; with the passphrase, also keep its token encrypted under it. */
async function markEncrypted(cfg: SourceConfig, passphrase?: string) {
  if (passphrase) {
    const token = await getToken(cfg.id, passphrase).catch(() => null)
    if (token) await setToken(cfg.id, token, passphrase)
    passes.set(cfg.id, passphrase)
  }
  await saveSource({ ...cfg, encrypted: true })
  await refresh()
}

/** Open `cfg`; an envelope found in a source saved as plain is remembered as encrypted from now on. */
async function open(cfg: SourceConfig, passphrase?: string) {
  await openSource(cfg, passphrase)
  if (!cfg.encrypted && sessionEncrypted() && activeSource()?.id === cfg.id) await markEncrypted(cfg, passphrase)
}

export async function boot(): Promise<void> {
  await refresh()
  const cfg = activeSource()
  if (cfg) await open(cfg, await passFor(cfg.id))
  else showSample()
}

/**
 * Switch to `cfg`. Pending edits are saved first; if they can't be, nothing switches (throws).
 * `leaveUnsaved` skips that: the edits stay in this device's cache and return when the source reopens (throws, staying put, if they can't be kept).
 */
export async function activate(cfg: SourceConfig, leaveUnsaved = false): Promise<void> {
  await (leaveUnsaved ? keepEdits() : flush())
  await setActive(cfg.id)
  await refresh()
  lib().select({ groupId: null, linkId: null })
  // The sample stays on screen until the source loads (or if it never does): edits there would be overwritten or lost.
  if (useSources.getState().sample) useLibrary.setState({ readOnly: true })
  await open(cfg, await passFor(cfg.id))
}

/** Retry the active source with a passphrase. false → still locked (wrong passphrase). */
export async function unlock(passphrase: string, remember: boolean): Promise<boolean> {
  const cfg = activeSource()
  if (!cfg) return false
  await open(cfg, passphrase)
  if (lib().status === 'locked') return false
  passes.set(cfg.id, passphrase)
  if (remember) await set(`pass:${cfg.id}`, passphrase)
  return true
}

/** Save a source config (and its token) on this device. */
export async function remember(cfg: SourceConfig, token?: string, passphrase?: string) {
  await saveSource(cfg)
  if (token) await setToken(cfg.id, token, cfg.encrypted ? passphrase : undefined)
  if (passphrase) passes.set(cfg.id, passphrase)
  await refresh()
}

/** The nav's collapsed groups for a library (src/ui/groupCollapse.ts): device UI state, dropped with the source. */
export const navCollapseKey = (lib: string) => `linkr:nav-collapsed:${lib}`

/** Forget a source on this device. The active one is flushed first unless `force` (throws if that fails). */
export async function forget(id: string, force = false): Promise<void> {
  const wasActive = useSources.getState().activeId === id
  if (wasActive) {
    if (!force) await flush()
    await closeSession() // timers stopped and cache writes landed: nothing can recreate cache:<id>
  }
  await removeSource(id)
  forgetKeys(id)
  passes.delete(id)
  await del(`pass:${id}`)
  try {
    localStorage.removeItem(navCollapseKey(id))
  } catch {
    /* storage blocked: nothing was kept either */
  }
  await refresh()
  if (wasActive) showSample()
}

export const encode = async (c: Collection, passphrase?: string) => {
  const text = serializeCollection(c)
  return passphrase ? encrypt(text, passphrase) : text
}

const where = (cfg: SourceConfig) =>
  cfg.kind === 's3' ? 'the S3 endpoint' : cfg.kind.startsWith('gitlab') ? 'GitLab' : cfg.kind === 'gist' || cfg.kind === 'github-file' ? 'GitHub' : 'the server'

/** A specific, token-free message that says what to do next. */
export function explain(e: unknown, cfg: SourceConfig): string {
  const msg = e instanceof Error ? e.message : String(e)
  if (/must use https/.test(msg)) return 'Use an https:// address. Plain http is allowed only for localhost.'
  if (msg === NEED_PASSPHRASE) return `${cfg.name} is encrypted. Switch to it and unlock it with its passphrase first.`
  if (msg === 'Wrong passphrase') return 'That passphrase did not unlock this source. Check it and try again.'
  if (!(e instanceof StorageError)) return msg
  if (e.code === 'auth') {
    if (cfg.kind === 'url') return 'The server refused access to this URL. Use a link that is publicly readable.'
    if (cfg.kind === 's3' && /region/.test(msg))
      return 'The S3 endpoint did not accept the request. Check the region and the endpoint/path-style setting.'
    if (cfg.kind === 's3')
      return 'The S3 endpoint rejected these keys. Check the access key, secret and region, and that the policy allows GetObject and PutObject on this key.'
    const scope =
      cfg.kind === 'gist' ? 'has Gists: Read and write (classic: the gist scope)' : cfg.kind === 'github-file' ? 'can read and write this repo' : 'has the api scope'
    return `${where(cfg)} rejected this token. Check that it is correct, not expired, and ${scope}.`
  }
  if (e.code === 'not-found') {
    if (cfg.kind === 'gist') return 'No Gist with a linkr.yaml at that ID. Check the ID, or leave it blank to create a new Gist.'
    if (cfg.kind === 'url') return 'Nothing found at that URL. Check the address.'
    if (cfg.kind === 'gitlab-snippet') return 'No snippet with that ID. Check the ID, or leave it blank to create a new one.'
    return 'No linkr.yaml there yet. Check the names, or use "Save library here" to create it.'
  }
  if (e.code === 'network') {
    if (/rate limit/i.test(msg)) return 'GitHub rate limit reached. Wait a few minutes and try again.'
    if (cfg.kind === 's3') {
      if (/^The S3 endpoint returned an error/.test(msg)) return `${msg}. Linkr will retry.`
      return /ETag/.test(msg) ? msg : `Could not reach the S3 endpoint. ${CORS_HINT}`
    }
    if (cfg.kind === 'url') return 'Could not load that URL. It may be offline, or the site may not allow other sites to read it (CORS).'
    return `Could not reach ${where(cfg)}. Check your connection and try again.`
  }
  if (e.code === 'unsupported') return 'That file is too large or is not a file. Choose a single linkr.yaml file.'
  return msg
}

/** Read the source once to prove it works before saving it; plain text must be a valid linkr.yaml. True → encrypted. */
async function probe(cfg: SourceConfig, token?: string): Promise<boolean> {
  try {
    const { text } = await createAdapter(cfg, token ?? null).load()
    if (isEncrypted(text)) return true
    const r = parseCollection(text)
    if (!r.ok) throw new Error(`This is not a valid linkr.yaml: ${r.error}`)
    return false
  } catch (e) {
    throw new Error(explain(e, cfg), { cause: e })
  }
}

export interface Draft {
  cfg: SourceConfig
  token?: string
  /** Set → encrypt the file and the stored token with it. */
  passphrase?: string
}

/** Gist / snippet with a blank ID → create one holding `seed`. */
async function createRemote(d: Draft, seed: Collection): Promise<Draft> {
  const { cfg, token = '' } = d
  try {
    if (cfg.kind === 'gist' && !cfg.gistId) return { ...d, cfg: { ...cfg, gistId: await createGist(token, await encode(seed, d.passphrase)) } }
    if (cfg.kind === 'gitlab-snippet' && !cfg.snippetId) {
      if (!secureHost(cfg.host)) throw new StorageError('auth', 'GitLab host must use https')
      return { ...d, cfg: { ...cfg, snippetId: await createSnippet(cfg.host, token, await encode(seed, d.passphrase)) } }
    }
  } catch (e) {
    throw new Error(explain(e, cfg), { cause: e })
  }
  return d
}

const isNew = (cfg: SourceConfig) => (cfg.kind === 'gist' && !cfg.gistId) || (cfg.kind === 'gitlab-snippet' && !cfg.snippetId)

/** Add a source and switch to it, loading what it holds. New Gists/snippets start from `seed`. */
export async function openDraft(d: Draft, seed: Collection = emptyCollection(), leaveUnsaved = false): Promise<void> {
  await (leaveUnsaved ? keepEdits() : flush())
  const created = isNew(d.cfg)
  d = await createRemote(d, seed)
  const remoteEncrypted = !created && (await probe(d.cfg, d.token))
  await remember(d.cfg, d.token, d.passphrase)
  await activate(d.cfg, leaveUnsaved)
  // Encryption was asked for an existing plain file: write it back encrypted now (merging, never overwriting).
  if (d.passphrase && !created && !remoteEncrypted && lib().status === 'saved') {
    await encryptSession(d.passphrase)
    await markEncrypted(d.cfg, d.passphrase) // the file is encrypted now: so are its config and token
  }
}

/** "Save to…": write the current library to a source (new or saved) and make it active, only once written. */
export async function saveDraftHere(d: Draft): Promise<void> {
  d = await createRemote(d, lib().collection)
  const isNewSource = !useSources.getState().sources.some((s) => s.id === d.cfg.id)
  const pass = d.passphrase ?? (await passFor(d.cfg.id))
  let encrypted: boolean
  try {
    if (d.token) await setToken(d.cfg.id, d.token, d.cfg.encrypted ? pass : undefined)
    ;({ encrypted } = await saveTo(d.cfg, pass))
  } catch (e) {
    // a failed new source leaves no token behind
    if (d.token && isNewSource) await del(`token:${d.cfg.id}`)
    throw new Error(explain(e, d.cfg), { cause: e })
  }
  if (encrypted) await markEncrypted(d.cfg, pass)
  else await saveSource(d.cfg)
  await setActive(d.cfg.id)
  await refresh()
}

/** Encrypt the active source: write it encrypted (merging remote changes), then record it. Throws if not written. */
export async function encryptActive(passphrase: string): Promise<void> {
  const cfg = activeSource()
  if (!cfg) return
  await encryptSession(passphrase)
  await markEncrypted(cfg, passphrase)
}

export const PUBLIC_REPO = 'This repo is public. Anyone can read your links. Encrypt first?'
export const UNKNOWN_REPO = 'Couldn’t check whether this repo is public. Encrypt first to be safe?'

/** Warning before an unencrypted write to a GitHub repo file: public, or unknown (fails closed). Null → fine. */
export async function repoRisk(cfg: SourceConfig, token?: string): Promise<string | null> {
  if (cfg.kind !== 'github-file' || cfg.encrypted) return null
  try {
    const t = token ?? (await getToken(cfg.id, await passFor(cfg.id))) ?? ''
    return (await isPublicRepo(cfg.owner, cfg.repo, t)) ? PUBLIC_REPO : null
  } catch {
    return UNKNOWN_REPO
  }
}

export async function startFresh(): Promise<void> {
  const cfg: SourceConfig = { id: newId(), name: 'This browser', kind: 'idb' }
  await idbAdapter(cfg.id).save(serializeCollection(emptyCollection()), null)
  await remember(cfg)
  await activate(cfg)
}

/** "Keep in this browser": the sample as it is now becomes a library in this browser, and opens. */
export async function keepSampleCopy(): Promise<void> {
  const cfg: SourceConfig = { id: newId(), name: 'This browser', kind: 'idb' }
  await idbAdapter(cfg.id).save(serializeCollection(lib().collection), null)
  await remember(cfg)
  await activate(cfg)
}

/**
 * A new library without File System Access: a handle-less `file` source ("Download on save"). The empty file
 * downloads now and on every explicit save; the device cache keeps edits between saves.
 */
async function newDownloadLibrary(name: string, leaveUnsaved: boolean): Promise<void> {
  // a fresh id and cfg on purpose: sync settings and readOnly of the wizard's draft don't apply to a download source
  const cfg: SourceConfig = { id: newId(), name, kind: 'file' }
  const empty = serializeCollection(emptyCollection())
  downloadYaml(empty) // first, still inside the user's click: browsers may block a download after awaits
  try {
    // the cache is this library's only copy in the app: written now, so a missing one later means it was lost
    await writeCache(cfg.id, empty, null, empty)
    await remember(cfg)
    await activate(cfg, leaveUnsaved)
  } catch (e) {
    await forget(cfg.id, true).catch(() => {}) // Finish can be pressed again without leaving a duplicate source
    throw e
  }
}

/**
 * Open a picked file. With a handle (File System Access, Chromium) it becomes a `file` source that saves
 * back to the same file; without one (input type=file) it becomes a browser copy.
 */
export async function openFileCopy(name: string, text: string, handle?: FileHandle, leaveUnsaved = false, created = false): Promise<void> {
  if (!isEncrypted(text)) {
    const r = parseCollection(text)
    if (!r.ok) throw new Error(`${name} is not a valid linkr.yaml: ${r.error}`)
  }
  const encrypted = isEncrypted(text) || undefined
  if (handle) {
    const cfg: SourceConfig = { id: newId(), name, kind: 'file', encrypted }
    await setFileHandle(cfg.id, handle)
    await remember(cfg)
    return activate(cfg, leaveUnsaved)
  }
  if (created) return newDownloadLibrary(name, leaveUnsaved)
  const cfg: SourceConfig = { id: newId(), name, kind: 'idb', encrypted }
  await idbAdapter(cfg.id).save(text, null)
  await remember(cfg)
  await activate(cfg, leaveUnsaved)
}

/** Token and passphrase kept for a saved source, to check it again. Never shown. */
export async function secretsFor(cfg: SourceConfig): Promise<{ token?: string; passphrase?: string }> {
  const passphrase = await passFor(cfg.id)
  const token = await getToken(cfg.id, passphrase).catch(() => null)
  return { token: token ?? undefined, passphrase }
}
