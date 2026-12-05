// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parse, stringify } from 'yaml'
import { decrypt, encrypt, isEncrypted } from './crypto'

describe('crypto', () => {
  it('round trips', async () => {
    const out = await encrypt('groups: []\nhéllo', 'pw')
    expect(await decrypt(out, 'pw')).toBe('groups: []\nhéllo')
  })
  it('detects envelopes', async () => {
    expect(isEncrypted(await encrypt('x', 'pw'))).toBe(true)
    expect(isEncrypted('groups: []')).toBe(false)
    expect(isEncrypted(': : [')).toBe(false)
    expect(isEncrypted('just text')).toBe(false)
  })
  it('rejects wrong passphrase', async () => {
    const out = await encrypt('x', 'pw')
    await expect(decrypt(out, 'bad')).rejects.toThrow('Wrong passphrase')
  })
  it('uses fresh salt/iv', async () => {
    expect(await encrypt('x', 'pw')).not.toBe(await encrypt('x', 'pw'))
  })
  it('uses 600000 iterations', async () => {
    expect(parse(await encrypt('x', 'pw')).iterations).toBe(600000)
  })
  it('handles ~1MB', async () => {
    const big = 'a'.repeat(1_000_000)
    expect(await decrypt(await encrypt(big, 'pw'), 'pw')).toBe(big)
  })
  it('rejects non-envelopes and absurd iterations', async () => {
    await expect(decrypt('groups: []', 'pw')).rejects.toThrow('Not a valid Linkr encrypted file')
    const env = parse(await encrypt('x', 'pw'))
    env.iterations = 1e12
    await expect(decrypt(stringify(env), 'pw')).rejects.toThrow('Not a valid Linkr encrypted file')
  })
  it('tampered ciphertext is Wrong passphrase', async () => {
    const env = parse(await encrypt('hello', 'pw'))
    const b = atob(env.ciphertext)
    env.ciphertext = btoa(String.fromCharCode(b.charCodeAt(0) ^ 1) + b.slice(1))
    await expect(decrypt(stringify(env), 'pw')).rejects.toThrow('Wrong passphrase')
  })
})
