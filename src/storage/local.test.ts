import { afterEach, describe, expect, it, vi } from 'vitest'
import { idbAdapter, urlAdapter } from './local'
import { StorageError } from './types'

afterEach(() => vi.unstubAllGlobals())

describe('idbAdapter', () => {
  it('round-trips and bumps version', async () => {
    const a = idbAdapter('rt')
    const { version } = await a.save('x: 1', null)
    expect(version).toBe('1')
    expect(await a.load()).toEqual({ text: 'x: 1', version: '1' })
    expect((await a.save('x: 2', '1')).version).toBe('2')
  })
  it('conflicts on stale base', async () => {
    const a = idbAdapter('cf')
    await a.save('a', null)
    await expect(a.save('b', null)).rejects.toMatchObject({ code: 'conflict' })
  })
  it('conflicts on stale non-null base', async () => {
    const a = idbAdapter('stale')
    await a.save('a', null)
    await a.save('b', '1')
    await expect(a.save('c', '1')).rejects.toMatchObject({ code: 'conflict' })
    expect((await a.load()).text).toBe('b')
  })
  it('load missing throws not-found', async () => {
    await expect(idbAdapter('none').load()).rejects.toMatchObject({ code: 'not-found' })
  })
})

describe('urlAdapter', () => {
  it('maps 404 and network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }))
    await expect(urlAdapter('http://x').load()).rejects.toMatchObject({ code: 'not-found' })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('boom')))
    await expect(urlAdapter('http://x').load()).rejects.toMatchObject({ code: 'network' })
  })
  it('loads text', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: async () => 'hi' }))
    expect(await urlAdapter('http://x').load()).toEqual({ text: 'hi', version: null })
  })
  it('save is readonly', async () => {
    const a = urlAdapter('http://x')
    expect(a.canWrite).toBe(false)
    const err = await a.save('t', null).catch((e) => e)
    expect(err).toBeInstanceOf(StorageError)
    expect(err.code).toBe('readonly')
    expect(err.name).toBe('StorageError')
  })
})
