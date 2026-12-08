import { clear, get, set } from 'idb-keyval'
import { beforeEach, describe, expect, it } from 'vitest'
import { encrypt } from '../crypto/crypto'
import { deleteAside, listAside, readAside } from './aside'
import { sealAside } from './sources'

const LIB = 'version: 1\ngroups: []\n'
const k = (id: string, t: number) => `cache-corrupt:${id}:${t}`

beforeEach(() => clear())

describe('set-aside copies', () => {
  it('lists a source’s copies newest first, with when, size and what they held', async () => {
    await set(k('s1', 1000), { text: 'broken: [', version: 'v1' })
    await set(k('s1', 2000), { text: 'x', version: 'v1', dirty: true, base: 'y' })
    await set(k('s2', 3000), { text: 'other', version: null })
    const l = await listAside('s1')
    expect(l.map((c) => [c.at, c.dirty, c.sealed, c.locked])).toEqual([
      [2000, true, false, false],
      [1000, false, false, false],
    ])
    expect(l[1].size).toBe(JSON.stringify({ text: 'broken: [', version: 'v1' }).length)
  })

  it('reads a plain copy as its text (the unsaved edits when it held some)', async () => {
    await set(k('s1', 1), { text: LIB, version: 'v1', dirty: true, base: 'old' })
    expect(await readAside('s1', k('s1', 1))).toBe(LIB)
  })

  it('a sealed copy needs the passphrase; a wrong one says so and reveals nothing', async () => {
    await set(k('s1', 1), { text: LIB, version: 'v1' })
    await sealAside('s1', (t) => encrypt(t, 'right horse'))
    const [c] = await listAside('s1')
    expect(c).toMatchObject({ sealed: true, locked: true, dirty: null })
    expect(JSON.stringify(await get(k('s1', 1)))).not.toContain('groups')
    await expect(readAside('s1', c.key)).rejects.toThrow('Passphrase needed')
    const err = await readAside('s1', c.key, 'wrong horse').catch((e: Error) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).toBe('Wrong passphrase')
    expect((err as Error).message).not.toContain('wrong horse')
    expect(await readAside('s1', c.key, 'right horse')).toBe(LIB)
  })

  it('a copy of an encrypted file is locked too, and opens with the passphrase', async () => {
    await set(k('s1', 1), { text: await encrypt(LIB, 'pw-123456'), version: 'v1' })
    const [c] = await listAside('s1')
    expect(c).toMatchObject({ sealed: false, locked: true })
    await expect(readAside('s1', c.key)).rejects.toThrow('Passphrase needed')
    expect(await readAside('s1', c.key, 'pw-123456')).toBe(LIB)
  })

  it('delete removes only that copy; other keys are refused', async () => {
    await set(k('s1', 1), { text: 'a', version: null })
    await set(k('s1', 2), { text: 'b', version: null })
    await set('token:s1', 'secret')
    expect(await deleteAside('s1', k('s1', 1))).toBe(true)
    expect((await listAside('s1')).map((c) => c.at)).toEqual([2])
    expect(await deleteAside('s1', 'token:s1')).toBe(false)
    await expect(readAside('s1', 'token:s1')).rejects.toThrow('Not a set-aside copy')
    await set(k('s2', 3), { text: 'theirs', version: null })
    await expect(readAside('s1', k('s2', 3))).rejects.toThrow('Not a set-aside copy')
    expect(await deleteAside('s1', k('s2', 3))).toBe(false)
    expect(await get(k('s2', 3))).toBeTruthy()
    expect(await get('token:s1')).toBe('secret')
  })

  it('a missing copy says so', async () => {
    await expect(readAside('s1', k('s1', 9))).rejects.toThrow('no longer on this device')
  })
})
