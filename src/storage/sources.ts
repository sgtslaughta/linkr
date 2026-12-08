import { del, get, keys, set } from 'idb-keyval'
import { decrypt, encrypt, isEncrypted } from '../crypto/crypto'
import { cleanSync } from './syncPrefs'
import type { SourceConfig } from './types'

/** Saved sources; sync settings that aren't valid are dropped (the defaults apply). */
export async function listSources(): Promise<SourceConfig[]> {
  return ((await get<SourceConfig[]>('sources')) ?? []).map(({ sync, readOnly, ...s }) => {
    const ok = cleanSync(sync)
    return { ...s, ...(ok && { sync: ok }), ...(readOnly === true && { readOnly }) } as SourceConfig
  })
}

export async function saveSource(s: SourceConfig): Promise<void> {
  const all = await listSources()
  const i = all.findIndex((x) => x.id === s.id)
  if (i < 0) all.push(s)
  else all[i] = s
  await set('sources', all)
}

export async function removeSource(id: string): Promise<void> {
  await set('sources', (await listSources()).filter((s) => s.id !== id))
  const aside = await corruptKeys(id)
  await Promise.all([del(`token:${id}`), del(`cache:${id}`), del(`fh:${id}`), ...aside.map((k) => del(k))])
  if ((await getActive()) === id) await del('activeSource')
}

export const getActive = async (): Promise<string | null> => (await get<string>('activeSource')) ?? null
export const setActive = (id: string): Promise<void> => set('activeSource', id)

export const NEED_PASSPHRASE = 'Passphrase needed'

/** Decrypts when stored encrypted. Throws NEED_PASSPHRASE without one, 'Wrong passphrase' on a bad one. */
export async function getToken(id: string, passphrase?: string): Promise<string | null> {
  const stored = await get<string>(`token:${id}`)
  if (!stored) return null
  if (!isEncrypted(stored)) return stored
  if (!passphrase) throw new Error(NEED_PASSPHRASE)
  return decrypt(stored, passphrase)
}

export async function setToken(id: string, token: string, passphrase?: string): Promise<void> {
  await set(`token:${id}`, passphrase ? await encrypt(token, passphrase) : token)
}

/**
 * Device copy of a source. Clean: `text` is what the source holds at `version`.
 * Dirty (unsaved edits): `text` is the edited library and `base` what the source held at `version`.
 * Both are stored exactly as the source stores them: encrypted sources stay encrypted.
 */
export interface CacheEntry {
  text: string
  version: string | null
  dirty?: true
  base?: string
}

export async function readCache(id: string): Promise<CacheEntry | null> {
  return (await get<CacheEntry>(`cache:${id}`)) ?? null
}

/** Move an unreadable cache entry to `cache-corrupt:<id>:<time>`: kept, and never overwritten by a later one. */
export async function setAsideCache(id: string): Promise<void> {
  const entry = await get<CacheEntry>(`cache:${id}`)
  if (entry) await set(`cache-corrupt:${id}:${Date.now()}`, entry)
  await del(`cache:${id}`)
}

/** Set-aside entries of a source, oldest first. */
export const corruptKeys = async (id: string): Promise<string[]> =>
  (await keys())
    .map(String)
    .filter((k) => k.startsWith(`cache-corrupt:${id}:`))
    .sort()

/** Encrypt set-aside entries in place, as `{ sealed: <envelope of the entry's JSON> }`; already sealed ones stay. */
export async function sealAside(id: string, seal: (text: string) => Promise<string>): Promise<void> {
  for (const k of await corruptKeys(id)) {
    const entry = await get<unknown>(k)
    if (entry && typeof entry === 'object' && 'sealed' in entry) continue
    await set(k, { sealed: await seal(JSON.stringify(entry)) })
  }
}

/** Drop the device copy (e.g. plaintext that must not outlive encryption). */
export const deleteCache = (id: string): Promise<void> => del(`cache:${id}`)

export const writeCache = (id: string, text: string, version: string | null, base?: string): Promise<void> =>
  set(`cache:${id}`, base === undefined ? { text, version } : { text, version, dirty: true, base })

/** Hashes of third-party custom CSS this device allowed. Device-only: never in the synced library. */
const CSS_ALLOWED = 'device:css-allowed'
const CSS_ALLOWED_MAX = 50

export async function getCssAllowed(): Promise<string[]> {
  const l = await get<unknown>(CSS_ALLOWED)
  return Array.isArray(l) ? l.filter((h): h is string => typeof h === 'string') : []
}

/** Newest last; past the cap the oldest go first. */
export async function allowCss(hash: string): Promise<void> {
  const l = (await getCssAllowed()).filter((h) => h !== hash)
  l.push(hash)
  await set(CSS_ALLOWED, l.slice(-CSS_ALLOWED_MAX))
}
