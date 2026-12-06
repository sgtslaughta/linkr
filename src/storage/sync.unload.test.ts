import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { get, keys, set } from 'idb-keyval'
import { isEncrypted } from '../crypto/crypto'
import { useLibrary } from '../store/library'
import { DRAFT_FAILED } from './draft'
import { AT_RISK, PLAIN_LEFT } from './messages'
import { encryptSession, openSource, saveNow, sessionEncrypted, unloadRisk } from './sync'
import { StorageError, type SourceConfig, type StorageAdapter } from './types'
import { base, closeTab, coll, draftSaved, editTitle, hold, link, mockAdapter, yaml } from './testkit'

const fake = vi.hoisted(() => ({
  adapter: null as unknown as StorageAdapter,
  failCache: false,
  failAside: false,
  failDelete: false,
}))
vi.mock('./registry', () => ({ createAdapter: () => fake.adapter }))
vi.mock('./sources', async (orig) => {
  const m = await orig<typeof import('./sources')>()
  const writeCache: typeof m.writeCache = async (...a) => {
    if (fake.failCache) throw new Error('quota')
    return m.writeCache(...a)
  }
  const setAsideCache: typeof m.setAsideCache = async (id) => {
    if (fake.failAside) throw new Error('quota')
    return m.setAsideCache(id)
  }
  const deleteCache: typeof m.deleteCache = async (id) => {
    if (fake.failDelete) throw new Error('quota')
    return m.deleteCache(id)
  }
  return { ...m, writeCache, setAsideCache, deleteCache }
})

const adapter = () => mockAdapter(fake)

let n = 0
let cfg: SourceConfig
beforeEach(() => {
  cfg = { id: `u${n++}`, name: 'test', kind: 'gist', gistId: 'x' }
  closeTab()
  fake.failCache = false
  fake.failAside = false
  fake.failDelete = false
})
afterEach(() => vi.useRealTimers())

describe('edits only in this tab', () => {
  const open = async () => {
    const a = adapter()
    a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    return a
  }
  const unload = () => {
    const e = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(e)
    return e.defaultPrevented
  }

  it('keeps warning after a failed draft write, guards unload, and clears once a draft lands', async () => {
    const a = await open()
    fake.failCache = true
    editTitle(0, 'mine')
    await vi.waitFor(() => expect(useLibrary.getState().statusMessage).toBe(DRAFT_FAILED), { timeout: 3000 })
    a.save.mockRejectedValueOnce(new StorageError('network', 'down'))
    await saveNow()
    expect(useLibrary.getState().status).toBe('offline')
    expect(useLibrary.getState().statusMessage).toContain(AT_RISK)
    expect(unloadRisk()).toBe(true)
    expect(unload()).toBe(true)

    fake.failCache = false
    editTitle(0, 'mine again')
    await draftSaved(cfg.id)
    await vi.waitFor(() => expect(unloadRisk()).toBe(false))
    expect(unload()).toBe(false)
  })

  it('does not guard unload when the draft is kept on the device', async () => {
    await open()
    editTitle(0, 'mine')
    await draftSaved(cfg.id)
    expect(unload()).toBe(false)
  })

  it('a retry armed for one source never fires a save on the next', async () => {
    const a = await open()
    editTitle(0, 'mine')
    a.save.mockRejectedValueOnce(new StorageError('network', 'down'))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await saveNow()
    const b = adapter()
    b.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    b.save.mockResolvedValue({ version: 'v2' })
    await openSource({ ...cfg, id: `${cfg.id}-b` })
    editTitle(0, 'on b')
    await vi.advanceTimersByTimeAsync(60_000)
    vi.useRealTimers()
    expect(b.save).not.toHaveBeenCalled()
  })

  it('encryptSession never downgrades once an encrypted write landed', async () => {
    const a = await open()
    editTitle(0, 'mine')
    const first = hold()
    a.save.mockReturnValueOnce(first.promise).mockRejectedValueOnce(new StorageError('network', 'down'))
    const encrypting = encryptSession('pw')
    await vi.waitFor(() => expect(a.save).toHaveBeenCalled(), { timeout: 5000 })
    editTitle(0, 'during') // forces a second round, which fails
    first.release({ version: 'v2' })
    await expect(encrypting).resolves.toBeUndefined()
    expect(sessionEncrypted()).toBe(true)
    expect(useLibrary.getState().status).toBe('offline')
    expect(isEncrypted(a.save.mock.calls[0][0])).toBe(true)
  }, 15000)

  it('a set-aside draft is still reported when loading then fails', async () => {
    await set(`cache:${cfg.id}`, { text: '[unclosed', version: 'v1', dirty: true, base: yaml(base) })
    adapter().load.mockRejectedValue(new StorageError('network', 'down'))
    await openSource(cfg)
    expect(useLibrary.getState().status).toBe('offline')
    expect(useLibrary.getState().statusMessage).toContain('set aside')
  })
})

describe('unload while a draft is pending', () => {
  const open = async () => {
    const a = adapter()
    a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    return a
  }
  const unload = () => {
    const e = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(e)
    return e.defaultPrevented
  }

  it('prompts right after an edit, and no longer once the draft has landed', async () => {
    await open()
    editTitle(0, 'mine')
    expect(unload()).toBe(true) // also starts the draft write
    await draftSaved(cfg.id)
    await vi.waitFor(() => expect(unload()).toBe(false))
  })

  it('the online retry only saves the session it was armed for', async () => {
    const a = await open()
    editTitle(0, 'mine')
    a.save.mockRejectedValueOnce(new StorageError('network', 'down'))
    await saveNow()
    const b = adapter()
    b.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    b.save.mockResolvedValue({ version: 'v2' })
    await openSource({ ...cfg, id: `${cfg.id}-b` })
    editTitle(0, 'on b')
    window.dispatchEvent(new Event('online'))
    await new Promise((r) => setTimeout(r, 50))
    expect(b.save).not.toHaveBeenCalled()
  })

  it('the online retry never starts a save the user must start (a download)', async () => {
    const a = adapter()
    Object.assign(a, { autosave: false })
    a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    a.save.mockRejectedValueOnce(new StorageError('network', 'down')).mockResolvedValue({ version: null })
    await openSource(cfg)
    editTitle(0, 'mine')
    await saveNow()
    window.dispatchEvent(new Event('online'))
    await new Promise((r) => setTimeout(r, 50))
    expect(a.save).toHaveBeenCalledTimes(1)
  })

  it('a draft that could not be set aside is left untouched and reported', async () => {
    const corrupt = { text: '[unclosed', version: 'v1', dirty: true, base: yaml(base) }
    await set(`cache:${cfg.id}`, corrupt)
    fake.failAside = true
    await open()
    expect(useLibrary.getState().statusMessage).toContain('left unchanged')
    expect(useLibrary.getState().statusMessage).not.toContain('were set aside')
    editTitle(0, 'mine')
    await new Promise((r) => setTimeout(r, 1500))
    expect(await get(`cache:${cfg.id}`)).toEqual(corrupt)
    expect(unloadRisk()).toBe(true)
  })

  it('encryptSession still reports success when the session switched after the encrypted write landed', async () => {
    const a = await open()
    editTitle(0, 'mine')
    const first = hold()
    a.save.mockReturnValueOnce(first.promise)
    const encrypting = encryptSession('pw')
    await vi.waitFor(() => expect(a.save).toHaveBeenCalled(), { timeout: 5000 })
    const b = adapter()
    b.load.mockReturnValue(new Promise(() => {}))
    void openSource({ ...cfg, id: `${cfg.id}-b` })
    first.release({ version: 'v2' })
    await expect(encrypting).resolves.toBeUndefined()
  }, 15000)

  it('a conflict keeps saying the edits are only in this tab', async () => {
    const a = await open()
    fake.failCache = true
    editTitle(0, 'mine')
    await vi.waitFor(() => expect(useLibrary.getState().statusMessage).toBe(DRAFT_FAILED), { timeout: 3000 })
    a.save.mockRejectedValueOnce(new StorageError('conflict', 'changed'))
    a.load.mockResolvedValue({ text: yaml(coll(link('l_aaaaaaa1', 'theirs'), link('l_aaaaaaa2'))), version: 'v2' })
    await saveNow()
    expect(useLibrary.getState().status).toBe('conflict')
    expect(useLibrary.getState().statusMessage).toContain(AT_RISK)
  })

  it('a session that cannot cache prompts on unload from the first edit', async () => {
    await set(`cache:${cfg.id}`, { text: '[unclosed', version: 'v1', dirty: true, base: yaml(base) })
    fake.failAside = true
    await open()
    editTitle(0, 'mine')
    expect(unload()).toBe(true)
    await new Promise((r) => setTimeout(r, 100))
    expect(unloadRisk()).toBe(true)
  })
})

describe('no plaintext at rest after encrypting', () => {
  const open = async () => {
    const a = adapter()
    a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    return a
  }
  /** Everything this device keeps for the source, as one string. */
  const atRest = async () => {
    const ks = (await keys()).map(String).filter((k) => k === `cache:${cfg.id}` || k.startsWith(`cache-corrupt:${cfg.id}:`))
    return JSON.stringify(await Promise.all(ks.map((k) => get(k))))
  }

  it('throws, and stays plain, when the unencrypted copy cannot be removed', async () => {
    const a = await open()
    editTitle(0, 'mine')
    await draftSaved(cfg.id)
    fake.failCache = true
    fake.failDelete = true
    await expect(encryptSession('pw')).rejects.toThrow(PLAIN_LEFT)
    expect(sessionEncrypted()).toBe(false)
    expect(a.save).not.toHaveBeenCalled()
  }, 15000)

  it('seals set-aside entries and a copy kept as found', async () => {
    const secret = yaml(coll(link('l_aaaaaaa1', 'SECRETTITLE'), link('l_aaaaaaa2')))
    await set(`cache-corrupt:${cfg.id}:1`, { text: secret, version: 'v0', dirty: true, base: secret })
    await set(`cache:${cfg.id}`, { text: `${secret}\n[unclosed`, version: 'v1', dirty: true, base: yaml(base) })
    fake.failAside = true
    const a = await open() // the unreadable draft is kept as found
    fake.failAside = false
    a.save.mockResolvedValue({ version: 'v2' })
    expect(await atRest()).toContain('SECRETTITLE')
    await encryptSession('pw')
    expect(await atRest()).not.toContain('SECRETTITLE')
    expect((await keys()).map(String).filter((k) => k.startsWith(`cache-corrupt:${cfg.id}:`))).toHaveLength(2)
  }, 30000)
})
