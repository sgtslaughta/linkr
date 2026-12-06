import { decrypt, encrypt, isEncrypted } from '../crypto/crypto'
import { applyChoices, merge3, type Conflict } from '../model/merge'
import { emptyCollection, type Collection } from '../model/types'
import { parseCollection, serializeCollection } from '../model/yaml'
import { useLibrary } from '../store/library'
import { createAdapter } from './registry'
import { NEED_PASSPHRASE, getToken, readCache, writeCache } from './sources'
import { StorageError, type Loaded, type SourceConfig, type StorageAdapter } from './types'

const DEBOUNCE_MS = 2000
const MAX_CONFLICT_RETRIES = 3
const WRONG = 'Wrong passphrase'

interface Session {
  cfg: SourceConfig
  passphrase?: string
  adapter: StorageAdapter
  /** cfg.encrypted, or anything we loaded was an envelope: never write it back as plaintext. */
  encrypted: boolean
  /** Last-synced collection = merge base. null → nothing trustworthy loaded yet; never save. */
  base: Collection | null
  version: string | null
  syncedRev: number
}
interface Pending {
  merged: Collection
  conflicts: Conflict[]
  base: Collection
  theirs: Collection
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
let queue: Promise<void> = Promise.resolve()
let onlineHooked = false
let opens = 0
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

/** A corrupt cache is ignored (the remote is tried next); lock errors still propagate. */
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
  if (e instanceof StorageError && e.code === 'auth') {
    return lib().setStatus('error', 'Token rejected — check it in Sources')
  }
  lib().setStatus('error', msg)
}

const conflictStatus = (n: number) => lib().setStatus('conflict', `${n} conflict${n > 1 ? 's' : ''} to resolve`)

/** Replace the store with a synced copy and make it the merge base. */
function show(me: Session, d: Decoded, version: string | null) {
  lib().load(d.collection, d.readOnly || !me.adapter.canWrite)
  me.encrypted ||= d.encrypted
  me.base = d.collection
  me.version = version
  me.syncedRev = lib().rev
}

/** Bring a remote copy in: load it if we have no local edits, else 3-way merge into the store. */
async function integrate(me: Session, remote: Loaded): Promise<'clean' | 'stop'> {
  const theirs = await decode(remote.text, me.passphrase)
  if (me !== session) return 'stop'
  if (!me.base || !dirty(me)) {
    show(me, theirs, remote.version)
    return 'clean'
  }
  me.encrypted ||= theirs.encrypted
  const { merged, conflicts } = merge3(me.base, lib().collection, theirs.collection)
  if (conflicts.length) {
    pending = {
      merged, conflicts, base: me.base, theirs: theirs.collection, version: remote.version, rev: lib().rev, chosen: {},
    }
    conflictStatus(conflicts.length)
    return 'stop'
  }
  // syncedRev untouched → still dirty, so the merged result gets saved
  lib().load(merged, lib().readOnly)
  me.base = theirs.collection
  me.version = remote.version
  return 'clean'
}

export async function openSource(cfg: SourceConfig, passphrase?: string): Promise<void> {
  clearTimeout(timer)
  const gen = ++opens
  pending = null
  session = null
  lib().setStatus('idle')
  try {
    const token = await getToken(cfg.id, passphrase)
    if (gen !== opens) return
    const adapter = createAdapter(cfg, token)
    const me: Session = {
      cfg, passphrase, adapter, encrypted: !!cfg.encrypted, base: null, version: null, syncedRev: lib().rev,
    }
    session = me
    const cached = await readCache(cfg.id)
    const parsed = cached && (await decodeCache(cached.text, passphrase))
    if (me !== session) return
    if (cached && parsed) show(me, parsed, cached.version)
    const startVersion = me.version
    let remote: Loaded
    try {
      remote = await adapter.load()
    } catch (e) {
      const fresh = e instanceof StorageError && e.code === 'not-found' && cfg.kind === 'idb'
      if (!fresh) throw e
      if (me === session && !me.base) show(me, { collection: emptyCollection(), readOnly: false, encrypted: false }, null)
      return
    }
    // a save landed meanwhile → this remote copy is older than what we hold
    if (me !== session || me.version !== startVersion) return
    if (!parsed || remote.text !== cached.text || remote.version !== cached.version) {
      if ((await integrate(me, remote)) === 'stop') return
      await writeCache(cfg.id, remote.text, remote.version)
    }
    if (me !== session) return
    if (dirty(me)) scheduleSave()
    else lib().setStatus('saved')
  } catch (e) {
    if (gen === opens) fail(e)
  }
}

function retryWhenOnline() {
  if (onlineHooked) return
  onlineHooked = true
  window.addEventListener(
    'online',
    () => {
      onlineHooked = false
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
      me.version = version
      me.syncedRev = rev
      saved = true
      await writeCache(me.cfg.id, text, version)
      continue // edits made during the write are saved in the next round
    } catch (e) {
      if (me !== session) return
      lastError = e
      if (!(e instanceof StorageError && e.code === 'conflict')) {
        if (e instanceof StorageError && e.code === 'network') retryWhenOnline()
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

/** Stop syncing: nothing is loaded or saved until the next openSource/saveTo. */
export function closeSession(): void {
  clearTimeout(timer)
  ++opens
  session = null
  pending = null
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

/**
 * "Save to…": write the current library to `cfg`, replacing what it holds, and make it the session.
 * Pending edits travel with the library, so a failing old source does not block this. An encrypted
 * target is only written encrypted, with the passphrase that opens it. Throws, and keeps the
 * previous session, when the write did not happen. Returns whether the target is now encrypted.
 */
export async function saveTo(cfg: SourceConfig, passphrase?: string): Promise<{ encrypted: boolean }> {
  clearTimeout(timer)
  await queue // no save of the old session may land after the switch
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
  const prev = session
  ++opens
  pending = null
  // syncedRev one behind → dirty, so saveNow writes now
  const me: Session = { cfg, passphrase, adapter, encrypted, base: lib().collection, version, syncedRev: lib().rev - 1 }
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
  lastError = null
  me.syncedRev = lib().rev - 1 // force a write: the conflict path reloads and merges, never overwrites
  await saveNow()
  if (me === session && lib().status === 'saved' && !dirty(me)) return
  const err = unsaved()
  if (me === session && !pending) Object.assign(me, was)
  throw err
}

export function scheduleSave(): void {
  clearTimeout(timer)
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
  me.version = p.version
  await saveNow()
}

export const getPendingConflicts = (): Conflict[] => pending?.conflicts ?? []
