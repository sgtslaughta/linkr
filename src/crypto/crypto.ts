import { parse, stringify } from 'yaml'

export interface Envelope {
  'linkr-encrypted': 1
  kdf: 'PBKDF2-SHA256'
  iterations: number
  salt: string
  iv: string
  ciphertext: string
}

const ITERATIONS = 600000
const enc = new TextEncoder()

const b64 = (b: Uint8Array): string => {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
const unb64 = (s: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function deriveKey(pass: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/**
 * Session cache of derived keys, one per source (`scope`): PBKDF2 runs once per passphrase and salt, not
 * on every save. A source keeps encrypting under the salt it last used until its passphrase changes (each
 * envelope still gets a fresh IV). Memory only, non-extractable keys; forgetKeys on lock, sign-out,
 * removal and passphrase change. Calls without a scope (tokens, checks) never touch it.
 */
interface CachedKey {
  pass: string
  salt: string
  iterations: number
  key: Promise<CryptoKey>
}
const keys = new Map<string, CachedKey>()

/** Drop the cached key of one source, or of all. */
export function forgetKeys(scope?: string): void {
  if (scope === undefined) keys.clear()
  else keys.delete(scope)
}

function keyFor(pass: string, salt: string, iterations: number, scope?: string): Promise<CryptoKey> {
  const c = scope === undefined ? undefined : keys.get(scope)
  if (c && c.pass === pass && c.salt === salt && c.iterations === iterations) return c.key
  const key = deriveKey(pass, unb64(salt), iterations)
  if (scope !== undefined) {
    keys.set(scope, { pass, salt, iterations, key })
    key.catch(() => drop(scope, key))
  }
  return key
}

const drop = (scope: string | undefined, key: Promise<CryptoKey>) => {
  if (scope !== undefined && keys.get(scope)?.key === key) keys.delete(scope)
}

function parseEnvelope(text: string): Envelope | null {
  try {
    const o = parse(text)
    return o && typeof o === 'object' && o['linkr-encrypted'] === 1 ? (o as Envelope) : null
  } catch {
    return null
  }
}

export function isEncrypted(text: string): boolean {
  return parseEnvelope(text) !== null
}

/** `scope` (a source id): reuse that source's cached key and salt for this passphrase. */
export async function encrypt(plain: string, passphrase: string, scope?: string): Promise<string> {
  const c = scope === undefined ? undefined : keys.get(scope)
  const salt = c?.pass === passphrase && c.iterations === ITERATIONS ? c.salt : b64(crypto.getRandomValues(new Uint8Array(16)))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await keyFor(passphrase, salt, ITERATIONS, scope)
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plain)),
  )
  const env: Envelope = {
    'linkr-encrypted': 1,
    kdf: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    salt,
    iv: b64(iv),
    ciphertext: b64(ct),
  }
  return stringify(env)
}

const INVALID = 'Not a valid Linkr encrypted file'

function validEnvelope(text: string): Envelope {
  const e = parseEnvelope(text)
  const strs = e && [e.salt, e.iv, e.ciphertext].every((v) => typeof v === 'string')
  const it = e?.iterations ?? 0
  if (
    !e ||
    e.kdf !== 'PBKDF2-SHA256' ||
    !strs ||
    !Number.isInteger(it) ||
    it < 100000 ||
    it > 10000000
  )
    throw new Error(INVALID)
  return e
}

/** `scope` (a source id): reuse, or cache, the key for this envelope's salt. */
export async function decrypt(text: string, passphrase: string, scope?: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Encryption needs a secure (https) page')
  const env = validEnvelope(text)
  let iv, ct
  try {
    unb64(env.salt)
    iv = unb64(env.iv)
    ct = unb64(env.ciphertext)
  } catch {
    throw new Error(INVALID)
  }
  const pending = keyFor(passphrase, env.salt, env.iterations, scope)
  const key = await pending
  try {
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct))
  } catch {
    drop(scope, pending)
    throw new Error('Wrong passphrase')
  }
}
