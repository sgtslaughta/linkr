// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parse } from 'yaml'
import { decrypt, encrypt, forgetKeys } from './crypto'

const salt = (env: string) => (parse(env) as { salt: string }).salt
const iv = (env: string) => (parse(env) as { iv: string }).iv
let derive: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  forgetKeys()
  derive = vi.spyOn(crypto.subtle, 'deriveKey')
})
afterEach(() => vi.restoreAllMocks())

describe('derived-key cache (per source, in memory)', () => {
  it('a second save of the same source reuses the key and salt, never the IV', async () => {
    const a = await encrypt('one', 'pw', 's1')
    const b = await encrypt('two', 'pw', 's1')
    expect(derive).toHaveBeenCalledTimes(1)
    expect(salt(b)).toBe(salt(a))
    expect(iv(b)).not.toBe(iv(a))
    expect(await decrypt(b, 'pw')).toBe('two') // still a normal envelope
  })
  it('opening a file keys later saves: decrypt then encrypt derives once', async () => {
    const remote = await encrypt('lib', 'pw')
    derive.mockClear()
    expect(await decrypt(remote, 'pw', 's1')).toBe('lib')
    const saved = await encrypt('lib2', 'pw', 's1')
    expect(salt(saved)).toBe(salt(remote))
    expect(derive).toHaveBeenCalledTimes(1)
  })
  it('a changed passphrase re-derives with a new salt', async () => {
    const a = await encrypt('x', 'old', 's1')
    const b = await encrypt('x', 'new', 's1')
    expect(derive).toHaveBeenCalledTimes(2)
    expect(salt(b)).not.toBe(salt(a))
    await expect(decrypt(b, 'old')).rejects.toThrow('Wrong passphrase')
  })
  it('sources never share keys; unscoped calls are never cached', async () => {
    const a = await encrypt('x', 'pw', 's1')
    const b = await encrypt('x', 'pw', 's2')
    expect(salt(b)).not.toBe(salt(a))
    await encrypt('x', 'pw')
    await encrypt('x', 'pw')
    expect(derive).toHaveBeenCalledTimes(4)
  })
  it('a key that failed to decrypt is not kept', async () => {
    const env = await encrypt('x', 'pw', 's1')
    forgetKeys('s1')
    await expect(decrypt(env, 'bad', 's1')).rejects.toThrow('Wrong passphrase')
    await encrypt('y', 'bad', 's1')
    expect(derive).toHaveBeenCalledTimes(3)
  })
  it('forgetKeys(id) clears one source; forgetKeys() clears all', async () => {
    await encrypt('x', 'pw', 's1')
    await encrypt('x', 'pw', 's2')
    forgetKeys('s1')
    await encrypt('x', 'pw', 's1')
    await encrypt('x', 'pw', 's2')
    expect(derive).toHaveBeenCalledTimes(3)
    forgetKeys()
    await encrypt('x', 'pw', 's2')
    expect(derive).toHaveBeenCalledTimes(4)
  })
  it('a cached key never opens an envelope for a wrong passphrase', async () => {
    const env = await encrypt('x', 'pw', 's1')
    await expect(decrypt(env, 'wrong', 's1')).rejects.toThrow('Wrong passphrase')
  })
  it('an envelope with a new salt (another device saved) re-derives and opens', async () => {
    await encrypt('x', 'pw', 's1')
    const other = await encrypt('from elsewhere', 'pw')
    derive.mockClear()
    expect(await decrypt(other, 'pw', 's1')).toBe('from elsewhere')
    expect(derive).toHaveBeenCalledTimes(1)
  })
  it('cached keys are not extractable', async () => {
    await encrypt('x', 'pw', 's1')
    expect((await derive.mock.results[0].value).extractable).toBe(false)
  })
})
