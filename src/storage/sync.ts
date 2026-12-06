import { decrypt, encrypt, isEncrypted } from '../crypto/crypto'
import { applyChoices, merge3, type Conflict } from '../model/merge'
import { emptyCollection, type Collection } from '../model/types'
import { parseCollection, serializeCollection } from '../model/yaml'
import { useLibrary } from '../store/library'
import { DRAFT_FAILED, cacheSettled, dropEdits, flushEdits, trackEdits, writeDeviceCopy } from './draft'
import { createAdapter } from './registry'
import { NEED_PASSPHRASE, deleteCache, getToken, readCache, setAsideCache } from './sources'
import { StorageError, type Loaded, type SourceConfig, type StorageAdapter } from './types'

const DEBOUNCE_MS = 2000
const MAX_CONFLICT_RETRIES = 3
const RETRY_MS = 30_000
const RETRY_MAX_MS = 5 * 60_000
const WRONG = 'Wrong passphrase'

interface Session {
  cfg: SourceConfig
  passphrase?: string
  adapter: StorageAdapter
  /** cfg.encrypted, or anything we loaded was an envelope: never write it back as plaintext. */
  encrypted: boolean
  /** Last-synced collection = merge base. null → nothing trustworthy loaded yet; never save. */
  base: Collection | null
  /** `base` exactly as the source stores it (maybe encrypted); null → serialize `base`. */
  raw: string | null
  version: string | null
  syncedRev: number
}
interface Pending {
  merged: Collection
  conflicts: Conflict[]
  base: Collection
  theirs: Collection
  theirsRaw: string
  version: string | null
  rev: number
  chosen: Record<string, 'mine' | 'theirs'>
}
interface Decoded {
  collection: Collection
  readOnly: boolean
  encrypted: boolean
}

let session: Session | null = null
let pending: Pending | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let retryTimer: ReturnType<typeof setTimeout> | undefined
let retries = 0
let queue: Promise<void> = Promise.resolve()
let onlineHooked = false
let opens = 0
let needsAccess = false
/** The last error a save hit, so callers that must know (saveTo) can explain it precisely. */
let lastError: unknown = null

const lib = () => useLibrary.getState()
const dirty = (me: Session) => lib().rev !== me.syncedRev
const isLock = (e: unknown) => e instanceof Error && (e.message === WRONG || e.message === NEED_PASSPHRASE)

async function decode(text: string, passphrase?: string): Promise<Decoded> {
  const encrypted = isEncrypted(text)
  if (encrypted) {
    if (!passphrase) throw new Error(NEED_PASSPHRASE)
    text = await decrypt(text, passphrase)
  }
  const r = parseCollection(text)
  if (!r.ok) throw new Error(`Invalid linkr.yaml: ${r.error}`)
  return { collection: r.collection, readOnly: r.readOnly, encrypted }
}

/** An unreadable cache gives null (the caller sets it aside); lock errors still propagate. */
async function decodeCache(text: string, passphrase?: string): Promise<Decoded | null> {
  try {
    return await decode(text, passphrase)
  } catch (e) {
    if (isLock(e)) throw e
    return null
  }
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e)
  if (isLock(e)) return lib().setStatus('locked', msg)
  if (e instanceof StorageError && e.code === 'network') return lib().setStatus('offline', msg)
  if (e instanceof StorageError && e.code === 'permission') {
    needsAccess = true
    return lib().setStatus('error', msg)
  }
  if (e instanceof StorageError && e.code === 'auth') {
    return lib().setStatus('error', 'Token rejected — check it in Sources')
  }
  lib().setStatus('error', msg)
}

const conflictStatus = (n: number) => lib().setStatus('conflict', `${n} conflict${n > 1 ? 's' : ''} to resolve`)

/** Replace the store with a synced copy and make it the merge base. */
function show(me: Session, d: Decoded, version: string | null, raw: string | null) {
  lib().load(d.collection, d.readOnly || !me.adapter.canWrite)
  me.encrypted ||= d.encrypted
  me.base = d.collection
  me.raw = raw
  me.version = version
  me.syncedRev = lib().rev
}

/** Device copy of the session: clean, or a draft when unsaved. A lost draft is reported, never silent. */
async function persist(me: Session, edits = dirty(me) && !lib().readOnly ? lib().collection : null): Promise<boolean> {
  const ok = await writeDeviceCopy(me, edits)
  if (!ok && edits && me === session) lib().setStatus('error', DRAFT_FAILED)
  return ok
}

trackEdits(
  () => session,
  (me, collection) => {
    if (me === session && me.base && dirty(me)) void persist(me, collection)
  },
)

/** Before switching sessions: land the outgoing session's unsaved edits in its cache. */
function leave() {
  needsAccess = false
  flushEdits()
}

/** Bring a remote copy in: load it if we have no local edits, else 3-way merge into the store. */
async function integrate(me: Session, remote: Loaded): Promise<'clean' | 'stop'> {
  const theirs = await decode(remote.text, me.passphrase)
  if (me !== session) return 'stop'
  if (!me.base || !dirty(me)) {
    show(me, theirs, remote.version, remote.text)
    return 'clean'
  }
  me.encrypted ||= theirs.encrypted
  const { merged, conflicts } = merge3(me.base, lib().collection, theirs.collection)
  if (conflicts.length) {
    pending = {
      merged, conflicts, base: me.base, theirs: theirs.collection, theirsRaw: remote.text, version: remote.version, rev: lib().rev, chosen: {},
    }
    conflictStatus(conflicts.length)
    return 'stop'
  }
  // syncedRev untouched → still dirty, so the merged result gets saved
  lib().load(merged, lib().readOnly)
  me.base = theirs.collection
  me.raw = remote.text
  me.version = remote.version
  return 'clean'
}

const setAside = (name: string) =>
  `Unsaved edits to ${name} on this device couldn't be read, so they were set aside. Your library was loaded from the source.`

export async function openSource(cfg: SourceConfig, passphrase?: string): Promise<void> {
  clearTimeout(timer)
  const gen = ++opens
  leave()
  pending = null
  session = null
  lib().setStatus('idle')
  try {
    const token = await getToken(cfg.id, passphrase)
    if (gen !== opens) return
    const adapter = createAdapter(cfg, token)
    const me: Session = {
      cfg, passphrase, adapter, encrypted: !!cfg.encrypted, base: null, raw: null, version: null, syncedRev: lib().rev,
    }
    session = me
    await cacheSettled() // a draft of the previous session may still be landing
    const cached = await readCache(cfg.id)
    const cachedRaw = cached?.base ?? cached?.text
    const parsed = cached && (await decodeCache(cachedRaw!, passphrase))
    // unsaved edits from a closed tab: shown on top of their base and kept dirty so the next sync merges them
    const draft = cached?.dirty && parsed ? await decodeCache(cached.text, passphrase) : null
    // unreadable → kept under cache-corrupt:<id>, never overwritten; only a lost draft needs the user's attention
    const corrupt = !!cached && (!parsed || (!!cached.dirty && !draft))
    if (corrupt) await setAsideCache(cfg.id)
    const lostDraft = corrupt && !!cached.dirty
    if (me !== session) return
    if (cached && parsed) show(me, parsed, cached.version, cachedRaw!)
    if (draft) {
      lib().load(draft.collection, lib().readOnly)
      me.syncedRev = -1
      lib().setStatus('unsaved', 'Unsaved edits from your last visit')
    }
    const startVersion = me.version
    let remote: Loaded
    try {
      remote = await adapter.load()
    } catch (e) {
      const fresh = e instanceof StorageError && e.code === 'not-found' && cfg.kind === 'idb'
      if (!fresh) throw e
      if (me === session && !me.base) show(me, { collection: emptyCollection(), readOnly: false, encrypted: false }, null, null)
      return
    }
    // a save landed meanwhile → this remote copy is older than what we hold
    if (me !== session || me.version !== startVersion) return
    if (!parsed || remote.text !== cachedRaw || remote.version !== cached.version) {
      if ((await integrate(me, remote)) === 'stop') return
      await persist(me)
    }
    if (me !== session) return
    if (lostDraft) lib().setStatus('error', setAside(cfg.name))
    else if (!dirty(me)) lib().setStatus('saved')
    if (dirty(me)) scheduleSave()
  } catch (e) {
    if (gen !== opens) return
    fail(e)
    if (e instanceof StorageError && e.code === 'network' && session?.base && dirty(session)) retryLater()
  }
}

/** After a network failure: retry when the browser comes online, and with backoff while it claims to be. */
function retryLater() {
  clearTimeout(retryTimer)
  if (navigator.onLine) retryTimer = setTimeout(() => void saveNow(), Math.min(RETRY_MS * 2 ** retries++, RETRY_MAX_MS))
  if (onlineHooked) return
  onlineHooked = true
  window.addEventListener(
    'online',
    () => {
      onlineHooked = false
      clearTimeout(retryTimer)
      void saveNow()
    },
    { once: true },
  )
}

async function save(me: Session | null) {
  if (!me || me !== session || !me.base || pending) return
  if (!me.adapter.canWrite || lib().readOnly) return
  if (me.encrypted && !me.passphrase) return lib().setStatus('locked', NEED_PASSPHRASE)
  let saved = false
  let conflicts = 0
  while (dirty(me)) {
    const { collection, rev } = lib()
    lib().setStatus('saving')
    try {
      const plain = serializeCollection(collection)
      const text = me.encrypted ? await encrypt(plain, me.passphrase!) : plain
      const { version } = await me.adapter.save(text, me.version)
      if (me !== session) return
      me.base = collection
      me.raw = text
      me.version = version
      me.syncedRev = rev
      saved = true
      needsAccess = false
      retries = 0
      clearTimeout(retryTimer)
      await persist(me) // clean entry, or a fresh draft if edits landed during the write
      continue // edits made during the write are saved in the next round
    } catch (e) {
      if (me !== session) return
      lastError = e
      if (!(e instanceof StorageError && e.code === 'conflict')) {
        if (e instanceof StorageError && e.code === 'network') retryLater()
        return fail(e)
      }
    }
    if (++conflicts > MAX_CONFLICT_RETRIES) {
      return lib().setStatus('error', 'Could not save: the source keeps changing')
    }
    // Conflict: someone else (or our own landed write) moved the remote. Reload, merge, retry — idempotent.
    try {
      if ((await integrate(me, await me.adapter.load())) === 'stop') return
    } catch (e) {
      lastError = e
      if (me === session) fail(e)
      return
    }
  }
  if (saved && me === session) lib().setStatus('saved')
}

export function saveNow(): Promise<void> {
  clearTimeout(timer)
  const me = session
  queue = queue
    .then(() => save(me))
    .catch((e) => {
      if (me === session) fail(e)
    })
  return queue
}

/** Finish any in-flight save and write pending edits now. Throws, naming the cause, when they stay unsaved. */
export async function flush(): Promise<void> {
  clearTimeout(timer)
  const me = session
  await saveNow()
  if (!me || me !== session || !me.base || lib().readOnly || !me.adapter.canWrite) return
  if (pending) throw new Error('Resolve the sync conflicts first, or your latest edits would be lost.')
  if (dirty(me)) {
    const why = lib().statusMessage || 'they could not be saved'
    throw new Error(`Your latest edits are not saved to ${me.cfg.name} yet (${why}). Fix that first, or they would be lost.`)
  }
}

/**
 * Stop syncing: nothing is loaded, saved or cached until the next openSource/saveTo. Resolves once
 * in-flight cache writes have landed, so removing the source afterwards can't be undone by one.
 */
export async function closeSession(): Promise<void> {
  clearTimeout(timer)
  clearTimeout(retryTimer)
  dropEdits()
  ++opens
  session = null
  pending = null
  needsAccess = false
  await cacheSettled()
}

/** The active session writes encrypted envelopes (configured, or an envelope was loaded). */
export const sessionEncrypted = (): boolean => !!session?.encrypted

/** Restore `prev` after a failed switch, re-arming its pending save. */
function restore(prev: Session | null) {
  session = prev
  if (prev && dirty(prev)) scheduleSave()
}

const unsaved = () =>
  lib().readOnly
    ? new Error('This library is read-only.')
    : lastError instanceof Error && lib().status !== 'conflict'
      ? lastError
      : new Error(lib().statusMessage || 'Could not save.')

/** Read a "Save to…" target: its version, and whether it is (or must stay) encrypted. Throws if unusable. */
async function probeTarget(cfg: SourceConfig, passphrase?: string) {
  const adapter = createAdapter(cfg, await getToken(cfg.id, passphrase))
  let version: string | null = null
  let encrypted = !!cfg.encrypted
  try {
    const remote = await adapter.load()
    version = remote.version
    if (isEncrypted(remote.text)) {
      if (!passphrase) throw new Error(`${cfg.name} is encrypted. Unlock it with its passphrase before saving to it.`)
      await decrypt(remote.text, passphrase) // throws 'Wrong passphrase': never re-key someone else's file
      encrypted = true
    }
  } catch (e) {
    if (!(e instanceof StorageError && (e.code === 'not-found' || e.code === 'unsupported'))) throw e
  }
  if (encrypted && !passphrase) throw new Error(NEED_PASSPHRASE)
  return { adapter, version, encrypted }
}

/**
 * "Save to…": write the current library to `cfg`, replacing what it holds, and make it the session.
 * Pending edits travel with the library, so a failing old source does not block this. An encrypted
 * target is only written encrypted, with the passphrase that opens it. Throws, and keeps the
 * previous session, when the write did not happen. Returns whether the target is now encrypted.
 */
export async function saveTo(cfg: SourceConfig, passphrase?: string): Promise<{ encrypted: boolean }> {
  clearTimeout(timer)
  const prev = session
  let target: Awaited<ReturnType<typeof probeTarget>>
  try {
    await queue // no save of the old session may land after the switch
    target = await probeTarget(cfg, passphrase)
  } catch (e) {
    if (session === prev && prev && dirty(prev)) scheduleSave() // the old source keeps its pending save
    throw e
  }
  const { adapter, version, encrypted } = target
  ++opens
  leave() // the outgoing session's unsaved edits land in its own cache first
  pending = null
  // syncedRev one behind → dirty, so saveNow writes now
  const me: Session = { cfg, passphrase, adapter, encrypted, base: lib().collection, raw: null, version, syncedRev: lib().rev - 1 }
  session = me
  lastError = null
  await saveNow()
  if (session === me && lib().status === 'saved' && !dirty(me)) return { encrypted }
  const err = unsaved()
  if (session === me) restore(prev)
  throw err
}

/** Encrypt the active session from now on and write it now, merging remote changes on the way. */
export async function encryptSession(passphrase: string): Promise<void> {
  const me = session
  if (!me || !me.base) throw new Error('Open the source before encrypting it.')
  await queue
  const was = { encrypted: me.encrypted, passphrase: me.passphrase }
  Object.assign(me, { encrypted: true, passphrase })
  // re-seal the device copy first: no plaintext may sit under a source that is about to be encrypted
  if (!(await persist(me))) await deleteCache(me.cfg.id)
  lastError = null
  me.syncedRev = lib().rev - 1 // force a write: the conflict path reloads and merges, never overwrites
  await saveNow()
  if (me === session && lib().status === 'saved' && !dirty(me)) return
  const err = unsaved()
  if (me === session) {
    // config and token still say plain: the session must too, and so must its device copy
    Object.assign(me, was)
    await persist(me)
  }
  throw err
}

export function scheduleSave(): void {
  clearTimeout(timer)
  if (session?.adapter.autosave === false) return
  timer = setTimeout(() => void saveNow(), DEBOUNCE_MS)
}

/** Apply picks. Edits made while the dialog was open are re-merged, not dropped. */
export async function resolveConflicts(choices: Record<string, 'mine' | 'theirs'>): Promise<void> {
  const me = session
  const p = pending
  if (!p || !me) return
  let { merged, conflicts } = p
  if (lib().rev !== p.rev) ({ merged, conflicts } = merge3(p.base, lib().collection, p.theirs))
  const chosen = { ...p.chosen, ...choices }
  lib().load(applyChoices(merged, conflicts, chosen), lib().readOnly)
  const left = conflicts.filter((c) => !chosen[c.key])
  if (left.length) {
    pending = { ...p, merged: lib().collection, conflicts: left, rev: lib().rev, chosen }
    return conflictStatus(left.length)
  }
  pending = null
  me.base = p.theirs
  me.raw = p.theirsRaw
  me.version = p.version
  await saveNow()
}

/** True after a save or load was refused until the user allows access to the local file. */
export const needsFileAccess = (): boolean => needsAccess

/**
 * User-initiated save (Save button): call straight from the click/keydown handler. Asks for file access
 * first when needed, then saves (or reloads when nothing is unsaved). Otherwise it is just saveNow().
 */
export async function grantFileAccess(): Promise<void> {
  const me = session
  if (!needsAccess || !me?.adapter.requestAccess) return saveNow()
  if (!(await me.adapter.requestAccess())) return
  if (me !== session) return
  needsAccess = false
  if (me.base && dirty(me)) return saveNow()
  return openSource(me.cfg, me.passphrase)
}

export const getPendingConflicts = (): Conflict[] => pending?.conflicts ?? []
