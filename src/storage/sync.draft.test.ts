import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { get, set } from 'idb-keyval'
import { encrypt, isEncrypted } from '../crypto/crypto'
import { serializeCollection } from '../model/yaml'
import { emptyCollection, type Collection, type Group, type Link } from '../model/types'
import { useLibrary } from '../store/library'
import { DRAFT_FAILED } from './draft'
import { corruptKeys, readCache, removeSource } from './sources'
import {
  AT_RISK, SAVE_TO_DOWNLOAD, closeSession, encryptSession, grantFileAccess, needsFileAccess, openSource, saveNow, saveTo,
  scheduleSave, sessionEncrypted, unloadRisk,
} from './sync'
import { StorageError, type Loaded, type SourceConfig, type StorageAdapter } from './types'

const fake = vi.hoisted(() => ({
  adapter: null as unknown as StorageAdapter,
  failCache: false,
  /** set → cache writes wait for it (an in-flight write) */
  holdCache: null as Promise<void> | null,
}))
vi.mock('./registry', () => ({ createAdapter: () => fake.adapter }))
vi.mock('./sources', async (orig) => {
  const m = await orig<typeof import('./sources')>()
  const writeCache: typeof m.writeCache = async (...a) => {
    if (fake.holdCache) await fake.holdCache
    if (fake.failCache) throw new Error('quota')
    return m.writeCache(...a)
  }
  return { ...m, writeCache }
})

const T0 = '2026-01-01T00:00:00.000Z'
const link = (id: string, title = id): Link => ({ id, url: `https://${id}.test`, title, added: T0, updated: T0 })
const coll = (...links: Link[]): Collection => {
  const g: Group = { id: 'g_aaaaaaaa', name: 'G', added: T0, updated: T0, links, groups: [] }
  return { ...emptyCollection(), groups: [g] }
}
const yaml = (c: Collection) => serializeCollection(c)
const titles = () => useLibrary.getState().collection.groups[0]?.links.map((l) => l.title)
const editTitle = (i: number, title: string) =>
  useLibrary.getState().edit((d) => {
    d.groups[0].links[i].title = title
  })
const base = coll(link('l_aaaaaaa1'), link('l_aaaaaaa2'))

function adapter() {
  const a = {
    label: 'fake',
    canWrite: true,
    load: vi.fn<() => Promise<Loaded>>(),
    save: vi.fn<StorageAdapter['save']>(),
    requestAccess: vi.fn(async () => true),
  }
  fake.adapter = a
  return a
}
/** Tab closed: memory gone, only idb survives. */
const closeTab = () => {
  useLibrary.getState().load(emptyCollection())
  useLibrary.getState().setStatus('idle')
}
const draftSaved = (id: string) => vi.waitFor(async () => expect((await readCache(id))?.dirty).toBe(true), { timeout: 3000 })

let n = 0
let cfg: SourceConfig
beforeEach(() => {
  cfg = { id: `d${n++}`, name: 'test', kind: 'gist', gistId: 'x' }
  closeTab()
  fake.failCache = false
  fake.holdCache = null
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
})

/** A save that lands when the test says so (a never-landing one would block the shared save queue). */
function hold() {
  let release!: (v: { version: string }) => void
  const promise = new Promise<{ version: string }>((r) => (release = r))
  return { promise, release }
}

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

  it('a cache write in flight when the session closes lands before the source is removed', async () => {
    await open()
    let land!: () => void
    fake.holdCache = new Promise((r) => (land = r))
    editTitle(0, 'mine')
    await new Promise((r) => setTimeout(r, 1200)) // the draft write has started and is waiting
    const closing = closeSession()
    land()
    await closing
    await removeSource(cfg.id)
    await new Promise((r) => setTimeout(r, 200))
    expect(await get(`cache:${cfg.id}`)).toBeUndefined()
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
