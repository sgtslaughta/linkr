import { del, get, set } from 'idb-keyval'
import { decrypt, encrypt, isEncrypted } from '../crypto/crypto'
import type { SourceConfig } from './types'

export async function listSources(): Promise<SourceConfig[]> {
  return (await get<SourceConfig[]>('sources')) ?? []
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
  await Promise.all([del(`token:${id}`), del(`cache:${id}`)])
  if ((await getActive()) === id) await del('activeSource')
}

export const getActive = async (): Promise<string | null> => (await get<string>('activeSource')) ?? null
export const setActive = (id: string): Promise<void> => set('activeSource', id)

/** Decrypts when stored encrypted; encrypted without passphrase → null. Wrong passphrase throws. */
export async function getToken(id: string, passphrase?: string): Promise<string | null> {
  const stored = await get<string>(`token:${id}`)
  if (!stored) return null
  if (!isEncrypted(stored)) return stored
  return passphrase ? decrypt(stored, passphrase) : null
}

export async function setToken(id: string, token: string, passphrase?: string): Promise<void> {
  await set(`token:${id}`, passphrase ? await encrypt(token, passphrase) : token)
}

export async function readCache(id: string): Promise<{ text: string; version: string | null } | null> {
  return (await get<{ text: string; version: string | null }>(`cache:${id}`)) ?? null
}

export const writeCache = (id: string, text: string, version: string | null): Promise<void> =>
  set(`cache:${id}`, { text, version })
