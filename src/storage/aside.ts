import { del, get } from 'idb-keyval'
import { decrypt, isEncrypted } from '../crypto/crypto'
import { cacheTask } from './draft'
import { corruptKeys, NEED_PASSPHRASE } from './sources'

/**
 * Set-aside copies (`cache-corrupt:<id>:<time>`): a device copy that could not be read when its source
 * opened, kept instead of overwritten (setAsideCache). Encrypting the source seals them in place
 * (sealAside). Read back only here, for Sources → "Set-aside copies".
 */
export interface AsideCopy {
  key: string
  /** When it was set aside (ms). */
  at: number
  /** Stored size in bytes. */
  size: number
  /** Sealed when its source was encrypted: everything about it is behind the passphrase. */
  sealed: boolean
  /** Held unsaved edits; null while sealed (unknown). */
  dirty: boolean | null
  /** Opening it needs the passphrase (sealed, or a copy of an encrypted file). */
  locked: boolean
}

/** Only keys of source `id` are read or deleted. */
const mine = (id: string, key: string) => key.startsWith(`cache-corrupt:${id}:`)
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object'

/** A source's set-aside copies, newest first. */
export async function listAside(id: string): Promise<AsideCopy[]> {
  const out: AsideCopy[] = []
  for (const key of await corruptKeys(id)) {
    const v = await get<unknown>(key)
    if (!isObj(v)) continue
    const sealed = typeof v.sealed === 'string'
    out.push({
      key,
      at: Number(key.slice(key.lastIndexOf(':') + 1)) || 0,
      size: new TextEncoder().encode(JSON.stringify(v)).length,
      sealed,
      dirty: sealed ? null : !!v.dirty,
      locked: sealed || (typeof v.text === 'string' && isEncrypted(v.text)),
    })
  }
  return out.reverse()
}

/**
 * The copy's library as plain YAML text (its unsaved edits when it held some). Throws NEED_PASSPHRASE
 * when locked and none is given, 'Wrong passphrase' on a bad one. Never returns or logs the passphrase.
 */
export async function readAside(id: string, key: string, passphrase?: string): Promise<string> {
  if (!mine(id, key)) throw new Error('Not a set-aside copy')
  let v = await get<unknown>(key)
  if (!isObj(v)) throw new Error('This copy is no longer on this device.')
  const open = async (text: string) => {
    if (!passphrase) throw new Error(NEED_PASSPHRASE)
    return decrypt(text, passphrase)
  }
  if (typeof v.sealed === 'string') {
    try {
      v = JSON.parse(await open(v.sealed)) as unknown
    } catch (e) {
      if (e instanceof SyntaxError) throw new Error('This copy is damaged.', { cause: e })
      throw e
    }
  }
  const text = isObj(v) ? v.text : undefined
  if (typeof text !== 'string') throw new Error('This copy is empty.')
  return isEncrypted(text) ? open(text) : text
}

/** Delete one copy (queued behind cache writes, so a seal in flight cannot bring it back). */
export function deleteAside(id: string, key: string): Promise<boolean> {
  if (!mine(id, key)) return Promise.resolve(false)
  return cacheTask(() => del(key))
}
