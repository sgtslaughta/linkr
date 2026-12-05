import { decrypt, encrypt, isEncrypted } from '../crypto/crypto'
import { applyChoices, merge3, type Conflict } from '../model/merge'
import { emptyCollection, type Collection } from '../model/types'
import { parseCollection, serializeCollection } from '../model/yaml'
import { useLibrary } from '../store/library'
import { createAdapter } from './registry'
import { getToken, readCache, writeCache } from './sources'
import { StorageError, type Loaded, type SourceConfig, type StorageAdapter } from './types'

const DEBOUNCE_MS = 2000
const MAX_ATTEMPTS = 3

interface Session {
  cfg: SourceConfig
  passphrase?: string
  adapter: StorageAdapter
  /** Last-synced collection = merge base. null → nothing trustworthy loaded yet; never save. */
  base: Collection | null
  version: string | null
  syncedRev: number
}
interface Pending {
  merged: Collection
  conflicts: Conflict[]
  base: Collection
  version: string | null
}

let session: Session | null = null
let pending: Pending | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let queue: Promise<void> = Promise.resolve()
let onlineHooked = false
let opens = 0

const lib = () => useLibrary.getState()
const dirty = (me: Session) => lib().rev !== me.syncedRev

class Locked extends Error {}

async function decode(text: string, passphrase?: string): Promise<{ collection: Collection; readOnly: boolean }> {
  if (isEncrypted(text)) {
    if (!passphrase) throw new Locked('Passphrase needed')
    text = await decrypt(text, passphrase)
  }
  const r = parseCollection(text)
  if (!r.ok) throw new Error(`Invalid linkr.yaml: ${r.error}`)
  return r
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e)
  if (e instanceof Locked || msg === 'Wrong passphrase') return lib().setStatus('locked', msg)
  if (e instanceof StorageError && e.code === 'network') return lib().setStatus('offline', msg)
  if (e instanceof StorageError && e.code === 'auth') {
    return lib().setStatus('error', 'Token rejected — check it in Sources')
  }
  lib().setStatus('error', msg)
}

/** Replace the store with a synced copy and make it the merge base. */
function show(me: Session, parsed: { collection: Collection; readOnly: boolean }, version: string | null) {
  lib().load(parsed.collection, parsed.readOnly || !me.adapter.canWrite)
  me.base = parsed.collection
  me.version = version
  me.syncedRev = lib().rev
}

/** Bring a remote copy in: load it if we have no local edits, else 3-way merge into the store. */
async function integrate(me: Session, remote: Loaded): Promise<'clean' | 'conflict'> {
  const theirs = await decode(remote.text, me.passphrase)
  if (me !== session) return 'conflict'
  if (!me.base || !dirty(me)) {
    show(me, theirs, remote.version)
    return 'clean'
  }
  const { merged, conflicts } = merge3(me.base, lib().collection, theirs.collection)
  if (conflicts.length) {
    pending = { merged, conflicts, base: theirs.collection, version: remote.version }
    lib().setStatus('conflict', `${conflicts.length} conflict${conflicts.length > 1 ? 's' : ''} to resolve`)
    return 'conflict'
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
    const adapter = createAdapter(cfg, await getToken(cfg.id, passphrase))
    const me: Session = { cfg, passphrase, adapter, base: null, version: null, syncedRev: lib().rev }
    session = me
    const cached = await readCache(cfg.id)
    if (cached) {
      const parsed = await decode(cached.text, passphrase)
      if (me !== session) return
      show(me, parsed, cached.version)
    }
    let remote: Loaded
    try {
      remote = await adapter.load()
    } catch (e) {
      const fresh = e instanceof StorageError && e.code === 'not-found' && cfg.kind === 'idb'
      if (!fresh) throw e
      if (me === session && !me.base) show(me, { collection: emptyCollection(), readOnly: false }, null)
      return
    }
    if (me !== session) return
    if (!cached || remote.text !== cached.text || remote.version !== cached.version) {
      if ((await integrate(me, remote)) === 'conflict') return
      await writeCache(cfg.id, remote.text, remote.version)
    }
    if (me === session) lib().setStatus('saved')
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
  if (me.cfg.encrypted && !me.passphrase) return lib().setStatus('locked', 'Passphrase needed')
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (!dirty(me)) return
    const { collection, rev } = lib()
    lib().setStatus('saving')
    try {
      const plain = serializeCollection(collection)
      const text = me.cfg.encrypted ? await encrypt(plain, me.passphrase!) : plain
      const { version } = await me.adapter.save(text, me.version)
      if (me !== session) return
      me.base = collection
      me.version = version
      me.syncedRev = rev
      await writeCache(me.cfg.id, text, version)
      lib().setStatus('saved')
      return
    } catch (e) {
      if (me !== session) return
      if (!(e instanceof StorageError && e.code === 'conflict')) {
        if (e instanceof StorageError && e.code === 'network') retryWhenOnline()
        return fail(e)
      }
    }
    // Conflict: someone else (or our own landed write) moved the remote. Reload, merge, retry — idempotent.
    try {
      if ((await integrate(me, await me.adapter.load())) === 'conflict') return
    } catch (e) {
      if (me === session) fail(e)
      return
    }
  }
  lib().setStatus('error', 'Could not save: the source keeps changing')
}

export function saveNow(): Promise<void> {
  clearTimeout(timer)
  const me = session
  queue = queue.then(() => save(me)).catch(fail)
  return queue
}

export function scheduleSave(): void {
  clearTimeout(timer)
  timer = setTimeout(() => void saveNow(), DEBOUNCE_MS)
}

export async function resolveConflicts(choices: Record<string, 'mine' | 'theirs'>): Promise<void> {
  const me = session
  if (!pending || !me) return
  const { merged, conflicts, base, version } = pending
  pending = null
  lib().load(applyChoices(merged, conflicts, choices), lib().readOnly)
  me.base = base
  me.version = version
  await saveNow()
}

export const getPendingConflicts = (): Conflict[] => pending?.conflicts ?? []
