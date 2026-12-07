import { encrypt, isEncrypted } from '../crypto/crypto'
import type { Collection } from '../model/types'
import { serializeCollection } from '../model/yaml'
import { useLibrary } from '../store/library'
import { deleteCache, sealAside, setAsideCache, writeCache } from './sources'

/** Unsaved edits reach the device cache this long after the last edit… */
const DRAFT_MS = 1000
/** …and never later than this after the first unwritten one, even while typing on. */
const MAX_WAIT_MS = 2000

export const DRAFT_FAILED = "Couldn't keep unsaved edits on this device. Save before closing."

/** What the device cache needs from a session. */
export interface CacheTarget {
  cfg: { id: string }
  base: Collection | null
  /** `base` exactly as the source stores it (maybe encrypted); null → serialize `base`. */
  raw: string | null
  version: string | null
  encrypted: boolean
  passphrase?: string
}

let chain: Promise<unknown> = Promise.resolve()
let inflight = 0
/** Bumped per source by closeCache: that source's writes from before it must not leave anything behind. */
const epochs = new Map<string, number>()
const epochOf = (id: string) => epochs.get(id) ?? 0
/** Resolves once every queued cache write has landed (or failed). */
export const cacheSettled = (): Promise<void> => chain.then(() => undefined)

/**
 * Mirror a session into the device cache: a clean copy (`edits` null) or a dirty draft (edits + base).
 * State is captured now; writes run in call order. Encrypted sources are sealed, or not written at all.
 * Resolves false when nothing could be written.
 */
export function writeDeviceCopy(t: CacheTarget, edits: Collection | null): Promise<boolean> {
  const base = t.base
  if (!base) return Promise.resolve(true)
  const { raw, version, encrypted, passphrase } = t
  const id = t.cfg.id
  const at = epochOf(id)
  const seal = async (plain: string) => {
    if (!encrypted || isEncrypted(plain)) return plain
    return passphrase ? encrypt(plain, passphrase, id) : null
  }
  const write = async (text: string, baseText?: string) => {
    if (at !== epochOf(id)) return false
    await writeCache(id, text, version, baseText)
    if (at === epochOf(id)) return true
    await deleteCache(id) // the session closed (source forgotten) while this write was in flight: undo it
    return false
  }
  return cacheTask(async () => {
    const baseText = await seal(raw ?? serializeCollection(base))
    if (baseText === null) return false
    if (!edits) return write(baseText)
    const text = await seal(serializeCollection(edits))
    if (text === null) return false
    return write(text, baseText)
  })
}

/** Run a cache change in order with every other one. Resolves false if it threw. */
export function cacheTask(run: () => Promise<boolean | void>): Promise<boolean> {
  inflight++
  const ok = chain.then(run).then(
    (r) => r !== false,
    () => false,
  )
  chain = ok.finally(() => inflight--)
  return ok
}

/** Edits exist that the device cache doesn't hold yet: not yet written, or being written. */
export const draftPending = (): boolean => unwritten !== null || inflight > 0



/**
 * Edit tracking. The library is captured at edit time: by the time a draft is written the store may
 * hold something else (another source, the sample after "forget").
 */
let unwritten: { owner: object; collection: Collection; since: number } | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let onFlush: (owner: object, collection: Collection) => void = () => {}

export function trackEdits<T extends object>(current: () => T | null, flush: (owner: T, collection: Collection) => void): void {
  onFlush = flush as typeof onFlush
  useLibrary.subscribe((s, prev) => {
    const owner = current()
    if (s.rev === prev.rev || !owner || s.readOnly) return
    const since = unwritten?.owner === owner ? unwritten.since : Date.now()
    unwritten = { owner, collection: s.collection, since }
    clearTimeout(timer)
    const wait = Math.min(DRAFT_MS, since + MAX_WAIT_MS - Date.now())
    if (wait <= 0) flushEdits()
    else timer = setTimeout(flushEdits, wait)
  })
}

/** Write the latest unwritten edit now. */
export function flushEdits(): void {
  clearTimeout(timer)
  const e = unwritten
  unwritten = null
  if (e) onFlush(e.owner, e.collection)
}

/**
 * The active session is gone (its source `id` is being removed): drop its unwritten edits, and undo that
 * source's writes still queued or in flight. Other sources' writes are untouched.
 */
export function closeCache(id: string | undefined): void {
  clearTimeout(timer)
  unwritten = null
  if (id) epochs.set(id, epochOf(id) + 1)
}

/**
 * Before a source is encrypted no plaintext of it may stay on this device: an entry kept as found
 * (`kept`) is set aside, and set-aside entries are sealed with the passphrase. Resolves false on failure.
 */
export function sealDeviceCopies(id: string, passphrase: string, kept: boolean): Promise<boolean> {
  return cacheTask(async () => {
    if (kept) await setAsideCache(id).catch(() => deleteCache(id))
    await sealAside(id, (text) => encrypt(text, passphrase))
  })
}
