import { decrypt, isEncrypted } from '../crypto/crypto'
import type { Collection } from '../model/types'
import { parseCollection } from '../model/yaml'
import { createAdapter } from './registry'
import { NEED_PASSPHRASE, getToken } from './sources'
import { StorageError, type SourceConfig } from './types'

const WRONG = 'Wrong passphrase'

export interface Decoded {
  collection: Collection
  readOnly: boolean
  encrypted: boolean
}

/** A passphrase is missing or wrong: the source is locked, not broken. */
export const isLock = (e: unknown) => e instanceof Error && (e.message === WRONG || e.message === NEED_PASSPHRASE)

/** Stored text (maybe an encrypted envelope) → collection. Throws on a lock or invalid YAML. `scope`: the source id (key cache). */
export async function decode(text: string, passphrase?: string, scope?: string): Promise<Decoded> {
  const encrypted = isEncrypted(text)
  if (encrypted) {
    if (!passphrase) throw new Error(NEED_PASSPHRASE)
    text = await decrypt(text, passphrase, scope)
  }
  const r = parseCollection(text)
  if (!r.ok) throw new Error(`Invalid linkr.yaml: ${r.error}`)
  return { collection: r.collection, readOnly: r.readOnly, encrypted }
}

/** An unreadable cache gives null (the caller sets it aside); lock errors still propagate. */
export async function decodeCache(text: string, passphrase?: string, scope?: string): Promise<Decoded | null> {
  try {
    return await decode(text, passphrase, scope)
  } catch (e) {
    if (isLock(e)) throw e
    return null
  }
}

/** Read a "Save to…" target: its version, and whether it is (or must stay) encrypted. Throws if unusable. */
export async function probeTarget(cfg: SourceConfig, passphrase?: string) {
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
