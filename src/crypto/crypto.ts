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

const b64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b))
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

export async function encrypt(plain: string, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(passphrase, salt, ITERATIONS)
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plain)),
  )
  const env: Envelope = {
    'linkr-encrypted': 1,
    kdf: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    salt: b64(salt),
    iv: b64(iv),
    ciphertext: b64(ct),
  }
  return stringify(env)
}

export async function decrypt(text: string, passphrase: string): Promise<string> {
  try {
    const env = parseEnvelope(text)
    if (!env) throw new Error('not envelope')
    const key = await deriveKey(passphrase, unb64(env.salt), env.iterations)
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64(env.iv) },
      key,
      unb64(env.ciphertext),
    )
    return new TextDecoder().decode(pt)
  } catch {
    throw new Error('Wrong passphrase')
  }
}
