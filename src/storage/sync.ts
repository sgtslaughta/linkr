import { encrypt, forgetKeys } from '../crypto/crypto'
import { applyChoices, merge3, type Conflict } from '../model/merge'
import { emptyCollection } from '../model/types'
import { serializeCollection } from '../model/yaml'
import { useLibrary, type SaveStatus } from '../store/library'
import { decode, decodeCache, isLock, probeTarget, type Decoded } from './codec'
import {
  DRAFT_FAILED, cacheSettled, cacheTask, closeCache, flushEdits, sealDeviceCopies, trackEdits, writeDeviceCopy,
} from './draft'
import { supportsFileAccess } from './file'
import { createAdapter } from './registry'
import { NEED_PASSPHRASE, deleteCache, getToken, readCache, setAsideCache } from './sources'
import { AT_RISK, COPY_LOST, PLAIN_LEFT, SAVE_TO_DOWNLOAD, notKept, setAside, updatedFrom } from './messages'
import { MANUAL_SAVE, autosaves, pollOf } from './syncPrefs'
import { StorageError, type Loaded, type SourceConfig } from './types'
import { retryLater as armRetry, stopRetry } from './retry'
import { watchRemote } from './watch'
import type { Pending, Session } from './sessionTypes'
import { editsKept, hasUnsaved, keepFailed, setProbe } from './unsaved'
export { hasUnsaved, editsKept, savesOnRequest, unloadRisk } from './unsaved'

const DEBOUNCE_MS = 2000
const MAX_CONFLICT_RETRIES = 3

let session: Session | null = null
let pending: Pending | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let queue: Promise<void> = Promise.resolve()
let opens = 0
let needsAccess = false
/** A draft write failed: unsaved edits exist only in memory until a draft write or a save succeeds. */
let draftLost = false
/** The last error a save hit, so callers that must know (saveTo) can explain it precisely. */
let lastError: unknown = null

const lib = () => useLibrary.getState()
const dirty = (me: Session) => lib().rev !== me.syncedRev

/** Set the status; while edits exist only in this tab, the message keeps saying so. */
function say(s: SaveStatus, msg: string) {
  const loud = s === 'offline' || s === 'error' || s === 'conflict'
  const warn = draftLost && loud && msg !== DRAFT_FAILED && !msg.includes(AT_RISK)
  lib().setStatus(s, warn ? `${msg} ${AT_RISK}` : msg)
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e)
  if (isLock(e)) return say('locked', msg)
  if (e instanceof StorageError && e.code === 'network') return say('offline', msg)
  if (e instanceof StorageError && e.code === 'permission') needsAccess = true
  if (e instanceof StorageError && e.code === 'auth') return say('error', 'Token rejected — check it in Sources')
  say('error', msg)
}

const conflictStatus = (n: number) => say('conflict', `${n} conflict${n > 1 ? 's' : ''} to resolve`)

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
  // an unreadable entry we couldn't set aside must not be overwritten: nothing is cached this session
  const ok = me.keepCache ? false : await writeDeviceCopy(me, edits)
  if (me !== session || !edits) return ok
  draftLost = !ok
  if (!ok) say('error', DRAFT_FAILED)
  return ok
}

setProbe(
  () =>
    session && {
      ready: !!session.base, canWrite: session.adapter.canWrite, dirty: dirty(session), download: session.adapter.autosave === false,
      draftLost, keepCache: !!session.keepCache, locked: session.encrypted && !session.passphrase,
    },
)

trackEdits(
  () => session,
  (me, collection) => {
    if (me === session && me.base && dirty(me)) void persist(me, collection)
  },
)

/** Before leaving unsaved edits behind: write them to this device's cache and wait. Throws (stay!) if that can't be done. */
export async function keepEdits(): Promise<void> {
  const me = session
  if (!me || !hasUnsaved()) return
  const ok = await persist(me)
  if (ok && editsKept()) return
  throw new Error(keepFailed(me.keepCache ? "this device's saved copy couldn't be replaced" : 'this device refused the write'))
}

/** Before switching sessions: land the outgoing session's unsaved edits in its cache. */
function leave() {
  needsAccess = false
  flushEdits()
}

/** Bring a remote copy in: load it if we have no local edits, else 3-way merge into the store. */
async function integrate(me: Session, remote: Loaded): Promise<'clean' | 'stop'> {
  const theirs = await decode(remote.text, me.passphrase, me.cfg.id)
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

/** The watcher's current report ("Can't find …", "Can't read …"): cleared once checks succeed again. */
let watchIssue = ''

/**
 * The watcher saw version `v` on the source: reload a clean library ("Updated from …"), or 3-way merge
 * unsaved edits and save. Rejects, naming the source, when the change can't be loaded or read.
 */
function refresh(me: Session, v: string): Promise<void> {
  const run = queue.then(async () => {
    if (me !== session || !me.base || pending || me.version === v) return
    if ((await integrate(me, await me.adapter.load())) === 'stop') return
    await persist(me)
    if (me !== session) return
    // decided now, not before the load: an edit made meanwhile must be saved, not reported as synced
    if (dirty(me)) return autosaves(me) ? save(me) : scheduleSave()
    // keep any other warning (set-aside edits, draft failure)
    if (lib().status !== 'error' || lib().statusMessage === watchIssue) lib().setStatus('saved', updatedFrom(me.cfg.name))
  })
  queue = run.catch(() => {})
  return run.catch((e: unknown) => {
    throw new Error(`Can't read ${me.cfg.name}: ${e instanceof Error ? e.message : String(e)}`)
  })
}

/** Watch `me`'s source for outside changes (when it can be checked cheaply and saves on its own). */
function watch(me: Session | null) {
  const { adapter } = me ?? {}
  watchIssue = ''
  watchRemote(
    me && adapter?.peek && pollOf(me.cfg)
      ? {
          peek: () => adapter.peek!(),
          known: () => (me === session && me.base && !pending && adapter.autosave !== false ? me.version : undefined),
          changed: (v) => refresh(me, v),
          problem: (msg) => {
            if (me !== session) return
            if (msg) say('error', (watchIssue = msg))
            else if (lib().statusMessage === watchIssue) lib().setStatus(dirty(me) ? 'unsaved' : 'saved')
          },
        }
      : null,
    pollOf(me?.cfg),
  )
}

export async function openSource(cfg: SourceConfig, passphrase?: string): Promise<void> {
  clearTimeout(timer)
  const gen = ++opens
  leave()
  stopRetry()
  draftLost = false
  pending = null
  session = null
  lib().setStatus('idle')
  lib().setLoading(false)
  lib().setOpenFailed(false)
  let aside = '' // a set-aside draft is reported whatever else happens during this open
  try {
    const token = await getToken(cfg.id, passphrase)
    if (gen !== opens) return
    const adapter = createAdapter(cfg, token)
    const me: Session = {
      cfg, passphrase, adapter, encrypted: !!cfg.encrypted, base: null, raw: null, version: null, syncedRev: lib().rev,
    }
    session = me
    watch(me)
    await cacheSettled() // a draft of the previous session may still be landing
    const cached = await readCache(cfg.id)
    const cachedRaw = cached?.base ?? cached?.text
    const parsed = cached && (await decodeCache(cachedRaw!, passphrase, cfg.id))
    // unsaved edits from a closed tab: shown on top of their base and kept dirty so the next sync merges them
    const draft = cached?.dirty && parsed ? await decodeCache(cached.text, passphrase, cfg.id) : null
    // unreadable → kept under cache-corrupt:<id>, never overwritten; only a lost draft needs the user's attention
    const corrupt = !!cached && (!parsed || (!!cached.dirty && !draft))
    if (corrupt && !(await cacheTask(() => setAsideCache(cfg.id)))) me.keepCache = true
    if (corrupt && cached.dirty) aside = me.keepCache ? notKept(cfg.name) : setAside(cfg.name)
    if (me !== session) return
    if (cached && parsed) show(me, parsed, cached.version, cachedRaw!)
    else lib().setLoading(true)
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
      const unsupported = e instanceof StorageError && e.code === 'unsupported'
      // Download-on-save (no handle, so no File System Access): the device cache is the library, the file is only an export.
      const download = unsupported && cfg.kind === 'file' && !supportsFileAccess()
      const fresh = download || (e instanceof StorageError && e.code === 'not-found' && cfg.kind === 'idb')
      if (!fresh) throw e
      if (me !== session) return
      if (download && !(cached && parsed)) throw new StorageError('unsupported', COPY_LOST) // never open it empty as if saved
      if (!me.base) show(me, { collection: emptyCollection(), readOnly: false, encrypted: false }, null, null)
      // A new browser library is open: say so (waiters such as go-links key on a settled status).
      if (aside) say('error', aside)
      else if (download && dirty(me)) lib().setStatus('unsaved', `Unsaved edits from your last visit. ${SAVE_TO_DOWNLOAD}`)
      else if (lib().status === 'idle') lib().setStatus(dirty(me) ? 'unsaved' : 'saved')
      return
    }
    // a save landed meanwhile → this remote copy is older than what we hold
    if (me !== session || me.version !== startVersion) return
    if (!parsed || remote.text !== cachedRaw || remote.version !== cached.version) {
      if ((await integrate(me, remote)) === 'stop') return
      await persist(me)
    }
    if (me !== session) return
    if (aside) say('error', aside)
    else if (!dirty(me)) lib().setStatus('saved')
    if (dirty(me)) scheduleSave()
  } catch (e) {
    if (gen !== opens) return
    lib().setLoading(false)
    if (!session?.base && !isLock(e)) lib().setOpenFailed(true)
    if (!session?.base && isLock(e)) lib().load(emptyCollection(), true) // read-only: nothing behind Unlock, nothing to save over (P2-040)
    fail(e)
    if (aside) lib().setStatus(lib().status, `${lib().statusMessage} ${aside}`)
    if (e instanceof StorageError && e.code === 'network' && session?.base && dirty(session)) retryLater()
  }
}

/** After a network failure: save later, only for the session it was armed for, never a download. */
function retryLater() {
  const armed = session
  armRetry(() => {
    if (armed && armed === session && autosaves(armed)) void saveNow()
  })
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
      const text = me.encrypted ? await encrypt(plain, me.passphrase!, me.cfg.id) : plain
      const { version } = await me.adapter.save(text, me.version)
      if (me.encrypted) me.sealed = true // recorded even if the session switched meanwhile
      if (me !== session) return
      me.base = collection
      me.raw = text
      me.version = version
      me.syncedRev = rev
      saved = true
      needsAccess = false
      draftLost = false // the source holds these edits now
      stopRetry()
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
      return say('error', 'Could not save: the source keeps changing')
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
  stopRetry()
  closeCache(session?.cfg.id)
  forgetKeys()
  watch(null)
  ++opens
  lib().setLoading(false)
  lib().setOpenFailed(false)
  session = null
  pending = null
  needsAccess = false
  draftLost = false
  await cacheSettled()
}

/** The active session writes encrypted envelopes (configured, or an envelope was loaded). */
export const sessionEncrypted = (): boolean => !!session?.encrypted

/** Restore `prev` after a failed switch, re-arming its pending save. */
function restore(prev: Session | null) {
  session = prev
  watch(prev)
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
  stopRetry()
  pending = null
  // syncedRev one behind → dirty, so saveNow writes now
  const me: Session = { cfg, passphrase, adapter, encrypted, base: lib().collection, raw: null, version, syncedRev: lib().rev - 1 }
  session = me
  watch(me)
  lastError = null
  await saveNow()
  if (session === me && lib().status === 'saved' && !dirty(me)) {
    // written: the library on screen is now the source, so a failed open no longer blocks it
    lib().setLoading(false)
    lib().setOpenFailed(false)
    return { encrypted }
  }
  const err = unsaved()
  if (session === me) restore(prev)
  throw err
}

/** Encrypt the active session from now on and write it now, merging remote changes on the way. */
export async function encryptSession(passphrase: string): Promise<void> {
  const me = session
  if (!me || !me.base) throw new Error('Open the source before encrypting it.')
  await queue
  const id = me.cfg.id
  forgetKeys(id) // a new passphrase: new salt, new key
  // No plaintext of a source about to be encrypted may stay on this device: kept and set-aside entries first…
  if (!(await sealDeviceCopies(id, passphrase, !!me.keepCache))) throw new Error(PLAIN_LEFT)
  me.keepCache = false
  const was = { encrypted: me.encrypted, passphrase: me.passphrase }
  Object.assign(me, { encrypted: true, passphrase })
  // …then the device copy itself: re-sealed, or removed
  if (!(await persist(me)) && !(await cacheTask(() => deleteCache(id)))) {
    Object.assign(me, was)
    throw new Error(PLAIN_LEFT)
  }
  lastError = null
  me.syncedRev = lib().rev - 1 // force a write: the conflict path reloads and merges, never overwrites
  await saveNow()
  if (me === session && lib().status === 'saved' && !dirty(me)) return
  // An encrypted write landed (even if the session switched since): never downgrade to plain. Returning
  // lets the caller record the source as encrypted; a later failure shows in the status as usual.
  if (me.sealed) return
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
  const me = session
  if (me && !autosaves(me)) {
    if (me.base && dirty(me)) lib().setStatus('unsaved', me.adapter.autosave === false ? SAVE_TO_DOWNLOAD : MANUAL_SAVE)
    return
  }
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

/** Dev surfaces only (src/dev): list these conflicts in the dialog without a real sync. */
export function seedConflicts(conflicts: Conflict[]): void {
  const c = lib().collection
  pending = { merged: c, conflicts, base: c, theirs: c, theirsRaw: '', version: null, rev: lib().rev, chosen: {} }
}
