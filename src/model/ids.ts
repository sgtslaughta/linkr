import type { Id } from './types'

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz'
const LIMIT = 256 - (256 % ALPHABET.length) // reject bytes >= LIMIT to avoid modulo bias

function randomChars(length: number): string {
  let out = ''
  const buf = new Uint8Array(1)
  while (out.length < length) {
    crypto.getRandomValues(buf)
    if (buf[0] < LIMIT) out += ALPHABET[buf[0] % ALPHABET.length]
  }
  return out
}

export function newId(kind: 'link' | 'group'): Id {
  return `${kind === 'link' ? 'l' : 'g'}_${randomChars(8)}`
}
