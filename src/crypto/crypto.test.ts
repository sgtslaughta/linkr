// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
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
})
