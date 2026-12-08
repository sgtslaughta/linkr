import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { get, set } from 'idb-keyval'
import { encrypt, isEncrypted } from '../crypto/crypto'
import { useLibrary } from '../store/library'
import { DRAFT_FAILED } from './draft'
import { SAVE_TO_DOWNLOAD } from './messages'
import { corruptKeys, readCache, removeSource } from './sources'
import {
  closeSession, encryptSession, grantFileAccess, needsFileAccess, openSource, saveNow, saveTo,
  scheduleSave, sessionEncrypted,
} from './sync'
import { StorageError, type SourceConfig, type StorageAdapter } from './types'
import { base, closeTab, coll, draftSaved, editTitle, hold, link, mockAdapter, titles, yaml } from './testkit'

const fake = vi.hoisted(() => ({
  adapter: null as unknown as StorageAdapter,
  failCache: false,
  /** set → cache writes wait for it (an in-flight write) */
  holdCache: null as Promise<void> | null,
  failAside: false,
}))
vi.mock('./registry', () => ({ createAdapter: () => fake.adapter }))
vi.mock('./sources', async (orig) => {
  const m = await orig<typeof import('./sources')>()
  const writeCache: typeof m.writeCache = async (...a) => {
    if (fake.holdCache) await fake.holdCache
    if (fake.failCache) throw new Error('quota')
    return m.writeCache(...a)
  }
  const setAsideCache: typeof m.setAsideCache = async (id) => {
    if (fake.failAside) throw new Error('quota')
    return m.setAsideCache(id)
  }
  return { ...m, writeCache, setAsideCache }
})

const adapter = () => mockAdapter(fake)

let n = 0
let cfg: SourceConfig
beforeEach(() => {
  cfg = { id: `d${n++}`, name: 'test', kind: 'gist', gistId: 'x' }
  closeTab()
  fake.failCache = false
  fake.holdCache = null
  fake.failAside = false
})
afterEach(() => vi.useRealTimers())

describe('offline edits survive closing the tab', () => {
  it('restores a dirty edit on restart, keeps it dirty, then saves it against the cached base', async () => {
    adapter().load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    editTitle(0, 'mine')
    await draftSaved(cfg.id)
    closeTab()

    const a = adapter()
    a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    a.save.mockResolvedValue({ version: 'v2' })
    await openSource(cfg)
    expect(titles()).toEqual(['mine', 'l_aaaaaaa2'])
    expect(useLibrary.getState().status).toBe('unsaved')
    await saveNow()
    expect(a.save.mock.calls[0][1]).toBe('v1')
    expect(a.save.mock.calls[0][0]).toContain('title: mine')
    expect(await readCache(cfg.id)).toMatchObject({ version: 'v2' })
    expect((await readCache(cfg.id))?.dirty).toBeFalsy()
  })

  it('merges a restored edit with a remote change made meanwhile', async () => {
    adapter().load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    editTitle(0, 'mine')
    await draftSaved(cfg.id)
    closeTab()

    const a = adapter()
    a.load.mockResolvedValue({ text: yaml(coll(link('l_aaaaaaa1'), link('l_aaaaaaa2', 'theirs'))), version: 'v2' })
    a.save.mockResolvedValue({ version: 'v3' })
    await openSource(cfg)
    expect(titles()).toEqual(['mine', 'theirs'])
    await saveNow()
    expect(a.save.mock.calls[0][1]).toBe('v2')
    expect(useLibrary.getState().status).toBe('saved')
  })

  it('an S3 source keeps its edit across a restart and merges it with a remote change', async () => {
    cfg = { id: cfg.id, name: 'bucket', kind: 's3', endpoint: 'https://s3.test', bucket: 'b', key: 'k', region: 'r', pathStyle: true }
    adapter().load.mockResolvedValue({ text: yaml(base), version: '"e1"' })
    await openSource(cfg)
    editTitle(0, 'mine')
    await draftSaved(cfg.id)
    closeTab()

    const a = adapter()
    a.load.mockResolvedValue({ text: yaml(coll(link('l_aaaaaaa1'), link('l_aaaaaaa2', 'theirs'))), version: '"e2"' })
    a.save.mockResolvedValue({ version: '"e3"' })
    await openSource(cfg)
    expect(titles()).toEqual(['mine', 'theirs'])
    expect(useLibrary.getState().status).not.toBe('saved')
    await saveNow()
    expect(a.save.mock.calls[0][1]).toBe('"e2"')
    expect(useLibrary.getState().status).toBe('saved')
  })

  it('keeps the edit when restarting offline', async () => {
    adapter().load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    editTitle(0, 'mine')
    await draftSaved(cfg.id)
    closeTab()

    adapter().load.mockRejectedValue(new StorageError('network', 'down'))
    await openSource(cfg)
    expect(titles()).toEqual(['mine', 'l_aaaaaaa2'])
    expect(useLibrary.getState().status).toBe('offline')
  })

  it('an encrypted source never stores plaintext in the cache', async () => {
    cfg = { ...cfg, encrypted: true }
    adapter().load.mockResolvedValue({ text: await encrypt(yaml(base), 'pw'), version: 'v1' })
    await openSource(cfg, 'pw')
    editTitle(0, 'SECRETTITLE')
    await draftSaved(cfg.id)
    const raw = JSON.stringify(await get(`cache:${cfg.id}`))
    expect(raw).not.toContain('SECRETTITLE')
    expect(raw).not.toContain('l_aaaaaaa2')
    const c = (await readCache(cfg.id))!
    expect(isEncrypted(c.text) && isEncrypted(c.base!)).toBe(true)
    closeTab()

    adapter().load.mockResolvedValue({ text: await encrypt(yaml(base), 'pw'), version: 'v1' })
    await openSource(cfg, 'pw')
    expect(titles()).toEqual(['SECRETTITLE', 'l_aaaaaaa2'])
  }, 15000)
})

describe('file permission', () => {
  it('reports the needed permission, then grantFileAccess asks and saves', async () => {
    const a = adapter()
    a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    editTitle(0, 'mine')
    a.save.mockRejectedValueOnce(new StorageError('permission', 'Allow Linkr to save to links.yaml')).mockResolvedValue({ version: 'v2' })
    await saveNow()
    expect(useLibrary.getState()).toMatchObject({ status: 'error', statusMessage: 'Allow Linkr to save to links.yaml' })
    expect(needsFileAccess()).toBe(true)
    await grantFileAccess()
    expect(a.requestAccess).toHaveBeenCalled()
    expect(a.save).toHaveBeenCalledTimes(2)
    expect(useLibrary.getState().status).toBe('saved')
    expect(needsFileAccess()).toBe(false)
  })

  it('a write the folder refuses keeps the edit in memory and in the dirty cache, without a permission prompt', async () => {
    const a = adapter()
    a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    editTitle(0, 'mine')
    const msg = "Can't write to links.yaml: check you can write to its folder"
    a.save.mockRejectedValue(new StorageError('readonly', msg))
    await saveNow()
    expect(useLibrary.getState()).toMatchObject({ status: 'error', statusMessage: msg })
    expect(needsFileAccess()).toBe(false)
    expect(titles()).toEqual(['mine', 'l_aaaaaaa2'])
    await draftSaved(cfg.id)
    expect((await readCache(cfg.id))?.text).toContain('title: mine')
  })
})


describe('device cache safety', () => {
  const open = async () => {
    const a = adapter()
    a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    return a
  }

  it('closing the session before forgetting never resurrects the cache', async () => {
    await open()
    editTitle(0, 'mine')
    await closeSession()
    await removeSource(cfg.id)
    await new Promise((r) => setTimeout(r, 1500))
    expect(await get(`cache:${cfg.id}`)).toBeUndefined()
  })

  it('a cache write still in flight after the source is removed leaves nothing behind', async () => {
    await open()
    let land!: () => void
    fake.holdCache = new Promise((r) => (land = r))
    editTitle(0, 'mine')
    await new Promise((r) => setTimeout(r, 1200)) // the draft write has started and is waiting
    const closing = closeSession()
    await removeSource(cfg.id)
    land() // the write lands only after the source is gone
    await closing
    await new Promise((r) => setTimeout(r, 200))
    expect(await get(`cache:${cfg.id}`)).toBeUndefined()
  })

  it("forgetting one source never undoes another source's in-flight write", async () => {
    await open() // source A
    let land!: () => void
    fake.holdCache = new Promise((r) => (land = r))
    editTitle(0, 'mine')
    await new Promise((r) => setTimeout(r, 1200)) // A's draft write has started and is waiting
    const c = adapter()
    c.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    const cId = `${cfg.id}-c`
    void openSource({ ...cfg, id: cId })
    await new Promise((r) => setTimeout(r, 50)) // C is the session now, waiting for A's write
    const closing = closeSession() // forget C
    await removeSource(cId)
    land()
    await closing
    await new Promise((r) => setTimeout(r, 100))
    expect(await readCache(cfg.id)).toMatchObject({ dirty: true })
    expect((await readCache(cfg.id))!.text).toContain('title: mine')
  })

  it('a failed draft write is reported', async () => {
    await open()
    fake.failCache = true
    editTitle(0, 'mine')
    await vi.waitFor(() => expect(useLibrary.getState()).toMatchObject({ status: 'error', statusMessage: DRAFT_FAILED }), { timeout: 3000 })
  })

  it('writes a draft within 2 s even while edits keep coming', async () => {
    await open()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    for (let i = 0; i < 4; i++) {
      editTitle(0, `t${i}`)
      await vi.advanceTimersByTimeAsync(600)
    }
    vi.useRealTimers()
    await vi.waitFor(async () => expect((await readCache(cfg.id))?.dirty).toBe(true), { timeout: 300 })
  })

  it('sets a corrupt draft aside instead of overwriting it', async () => {
    await set(`cache:${cfg.id}`, { text: '[unclosed', version: 'v1', dirty: true, base: yaml(base) })
    await open()
    const [key] = await corruptKeys(cfg.id)
    expect(await get(key)).toMatchObject({ text: '[unclosed' })
    expect(useLibrary.getState().statusMessage).toContain('set aside')
  })

  it('an edit made during an in-flight save stays dirty in the cache', async () => {
    const a = await open()
    const first = hold()
    const second = hold()
    a.save.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    editTitle(0, 'first')
    const saving = saveNow()
    await vi.waitFor(() => expect(a.save).toHaveBeenCalled())
    editTitle(0, 'second')
    first.release({ version: 'v2' })
    await vi.waitFor(async () => expect(await readCache(cfg.id)).toMatchObject({ dirty: true, version: 'v2' }))
    expect((await readCache(cfg.id))!.text).toContain('title: second')
    second.release({ version: 'v3' })
    await saving
  })

  it('saveTo an encrypted target seals the serialized base of an unsaved draft', async () => {
    useLibrary.getState().load(base)
    const a = adapter()
    const write = hold()
    a.load.mockRejectedValue(new StorageError('not-found', 'none'))
    a.save.mockReturnValueOnce(write.promise).mockResolvedValue({ version: 'v2' })
    const saving = saveTo({ ...cfg, encrypted: true }, 'pw')
    await vi.waitFor(() => expect(a.save).toHaveBeenCalled(), { timeout: 5000 })
    editTitle(0, 'SECRETTITLE')
    await draftSaved(cfg.id)
    const raw = JSON.stringify(await get(`cache:${cfg.id}`))
    expect(raw).not.toContain('SECRETTITLE')
    expect(raw).not.toContain('l_aaaaaaa2')
    write.release({ version: 'v1' })
    await saving.catch(() => {})
  }, 15000)

  it('encryptSession re-seals a plaintext draft before writing', async () => {
    const a = await open()
    editTitle(0, 'SECRETTITLE')
    await draftSaved(cfg.id)
    const write = hold()
    a.save.mockReturnValueOnce(write.promise).mockResolvedValue({ version: 'v3' })
    const encrypting = encryptSession('pw')
    await vi.waitFor(() => expect(a.save).toHaveBeenCalled(), { timeout: 5000 })
    expect(JSON.stringify(await get(`cache:${cfg.id}`))).not.toContain('SECRETTITLE')
    write.release({ version: 'v2' })
    await encrypting
  }, 15000)

  it('encryptSession failing on a conflict reverts to plain', async () => {
    const a = await open()
    editTitle(0, 'mine')
    a.save.mockRejectedValueOnce(new StorageError('conflict', 'changed')).mockResolvedValue({ version: 'v3' })
    a.load.mockResolvedValue({ text: yaml(coll(link('l_aaaaaaa1', 'theirs'), link('l_aaaaaaa2'))), version: 'v2' })
    await expect(encryptSession('pw')).rejects.toThrow()
    expect(sessionEncrypted()).toBe(false)
  }, 15000)

  it('saveTo failing before the switch re-arms the old source save', async () => {
    const a = await open()
    a.save.mockResolvedValue({ version: 'v2' })
    editTitle(0, 'mine')
    scheduleSave()
    await expect(saveTo({ ...cfg, id: `${cfg.id}-x`, encrypted: true })).rejects.toThrow()
    await vi.waitFor(() => expect(a.save).toHaveBeenCalled(), { timeout: 3000 })
    expect(a.save.mock.calls[0][0]).toContain('title: mine')
  })

  it('a handle-less file source does not autosave; an explicit save still runs', async () => {
    const a = adapter()
    Object.assign(a, { autosave: false })
    a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    a.save.mockResolvedValue({ version: null })
    await openSource(cfg)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    editTitle(0, 'mine')
    scheduleSave()
    await vi.advanceTimersByTimeAsync(3000)
    vi.useRealTimers()
    expect(a.save).not.toHaveBeenCalled()
    expect(useLibrary.getState()).toMatchObject({ status: 'unsaved', statusMessage: SAVE_TO_DOWNLOAD })
    await saveNow()
    expect(a.save).toHaveBeenCalledTimes(1)
  })

  it('retries a network failure with backoff while the browser reports online', async () => {
    const a = await open()
    editTitle(0, 'mine')
    a.save.mockRejectedValueOnce(new StorageError('network', 'down')).mockResolvedValue({ version: 'v2' })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await saveNow()
    expect(useLibrary.getState().status).toBe('offline')
    await vi.advanceTimersByTimeAsync(30_000)
    vi.useRealTimers()
    await vi.waitFor(() => expect(useLibrary.getState().status).toBe('saved'))
    expect(a.save).toHaveBeenCalledTimes(2)
  })
})

