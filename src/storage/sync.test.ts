import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { get } from 'idb-keyval'
import { encrypt, isEncrypted } from '../crypto/crypto'
import { serializeCollection } from '../model/yaml'
import { emptyCollection, type Collection, type Group, type Link } from '../model/types'
import { useLibrary } from '../store/library'
import { corruptKeys, readCache, setToken, writeCache } from './sources'
import { getPendingConflicts, openSource, resolveConflicts, saveNow, saveTo, scheduleSave } from './sync'
import { StorageError, type Loaded, type SourceConfig, type StorageAdapter } from './types'

const fake = vi.hoisted(() => ({ adapter: null as unknown as StorageAdapter, byId: {} as Record<string, StorageAdapter> }))
vi.mock('./registry', () => ({ createAdapter: (c: SourceConfig) => fake.byId[c.id] ?? fake.adapter }))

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

let n = 0
let cfg: SourceConfig
function adapter(canWrite = true) {
  const a = {
    label: 'fake',
    canWrite,
    load: vi.fn<() => Promise<Loaded>>(),
    save: vi.fn<StorageAdapter['save']>(),
  }
  fake.adapter = a
  return a
}

beforeEach(() => {
  cfg = { id: `s${n++}`, name: 'test', kind: 'gist', gistId: 'x' }
  useLibrary.getState().load(emptyCollection())
  useLibrary.getState().setStatus('idle')
})
afterEach(() => vi.useRealTimers())

describe('openSource', () => {
  it('a new browser library with nothing stored yet opens empty and settled', async () => {
    cfg = { id: cfg.id, name: 'This browser', kind: 'idb' }
    adapter().load.mockRejectedValueOnce(new StorageError('not-found', 'Not found'))
    await openSource(cfg)
    expect(useLibrary.getState().collection.groups).toEqual([])
    expect(useLibrary.getState().status).toBe('saved')
  })

  it('shows the cached copy before the remote resolves', async () => {
    await writeCache(cfg.id, yaml(coll(link('l_cached01', 'cached'))), 'v1')
    let resolve!: (l: Loaded) => void
    const a = adapter()
    a.load.mockReturnValue(new Promise((r) => (resolve = r)))
    const done = openSource(cfg)
    await vi.waitFor(() => expect(titles()).toEqual(['cached']))
    resolve({ text: yaml(coll(link('l_cached01', 'remote'))), version: 'v2' })
    await done
    expect(titles()).toEqual(['remote'])
    expect(await readCache(cfg.id)).toMatchObject({ version: 'v2' })
  })

  it('keeps the cache and reports a rejected token', async () => {
    await writeCache(cfg.id, yaml(coll(link('l_cached01', 'cached'))), 'v1')
    adapter().load.mockRejectedValue(new StorageError('auth', 'Bad credentials'))
    await openSource(cfg)
    expect(titles()).toEqual(['cached'])
    const s = useLibrary.getState()
    expect(s.status).toBe('error')
    expect(s.statusMessage).toContain('Token')
  })

  it('wrong passphrase locks and never saves', async () => {
    cfg = { ...cfg, encrypted: true }
    const text = await encrypt(yaml(coll(link('l_secret01'))), 'right')
    await writeCache(cfg.id, text, 'v1')
    const a = adapter()
    a.load.mockResolvedValue({ text, version: 'v1' })
    await openSource(cfg, 'wrong')
    expect(useLibrary.getState()).toMatchObject({ status: 'locked', statusMessage: 'Wrong passphrase' })
    useLibrary.getState().edit((d) => {
      d.groups.push({ id: 'g_bbbbbbbb', name: 'x', added: T0, updated: T0, links: [], groups: [] })
    })
    await saveNow()
    expect(a.save).not.toHaveBeenCalled()
  })

  it('encrypted without passphrase is locked', async () => {
    cfg = { ...cfg, encrypted: true }
    await writeCache(cfg.id, await encrypt(yaml(coll()), 'pw'), 'v1')
    adapter().load.mockReturnValue(new Promise(() => {}))
    await openSource(cfg)
    expect(useLibrary.getState().status).toBe('locked')
  })

  it('P2-040: a locked open clears the previous library: nothing renders behind Unlock', async () => {
    useLibrary.getState().load(coll(link('l_previou1', 'Previous library link')))
    cfg = { ...cfg, encrypted: true }
    await writeCache(cfg.id, await encrypt(yaml(coll()), 'pw'), 'v1')
    adapter().load.mockReturnValue(new Promise(() => {}))
    await openSource(cfg)
    expect(useLibrary.getState().status).toBe('locked')
    expect(useLibrary.getState().collection.groups).toEqual([])
    expect(useLibrary.getState().readOnly).toBe(true) // nothing to edit or save over another source
  })

  it('P2-040 review C1: open A, then locked B: saving the locked placeholder over A is refused and A keeps its links', async () => {
    const aCfg: SourceConfig = { id: `sa${n++}`, name: 'A', kind: 'gist', gistId: 'a' }
    const a = { label: 'A', canWrite: true, load: vi.fn<() => Promise<Loaded>>(), save: vi.fn<StorageAdapter['save']>() }
    fake.byId[aCfg.id] = a
    a.load.mockResolvedValue({ text: yaml(coll(link('l_keepme01', 'A link'))), version: 'a1' })
    await openSource(aCfg)
    expect(titles()).toEqual(['A link'])
    cfg = { ...cfg, encrypted: true }
    await writeCache(cfg.id, await encrypt(yaml(coll()), 'pw'), 'v1')
    adapter().load.mockReturnValue(new Promise(() => {}))
    await openSource(cfg)
    expect(useLibrary.getState().status).toBe('locked')
    await expect(saveTo(aCfg)).rejects.toThrow(/read-only/i)
    expect(a.save).not.toHaveBeenCalled()
    delete fake.byId[aCfg.id]
  })
})

describe('saveNow', () => {
  const base = coll(link('l_aaaaaaa1'), link('l_aaaaaaa2'))

  it('auto-merges non-overlapping edits after a conflict', async () => {
    const a = adapter()
    a.load.mockResolvedValueOnce({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    editTitle(0, 'mine')
    const theirs = coll(link('l_aaaaaaa1'), link('l_aaaaaaa2', 'theirs'))
    a.load.mockResolvedValueOnce({ text: yaml(theirs), version: 'v2' })
    a.save.mockRejectedValueOnce(new StorageError('conflict', 'changed')).mockResolvedValueOnce({ version: 'v3' })
    await saveNow()
    expect(a.save).toHaveBeenCalledTimes(2)
    expect(a.save.mock.calls[1][1]).toBe('v2')
    expect(titles()).toEqual(['mine', 'theirs'])
    expect(useLibrary.getState().status).toBe('saved')
    expect(await readCache(cfg.id)).toMatchObject({ version: 'v3' })
  })

  it('retries safely when our own write already landed', async () => {
    const a = adapter()
    a.load.mockResolvedValueOnce({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    editTitle(0, 'mine')
    const landed = yaml(useLibrary.getState().collection)
    a.load.mockResolvedValueOnce({ text: landed, version: 'v2' })
    a.save.mockRejectedValueOnce(new StorageError('conflict', 'verify')).mockResolvedValueOnce({ version: 'v3' })
    await saveNow()
    expect(a.save.mock.calls[1]).toEqual([landed, 'v2'])
    expect(useLibrary.getState().status).toBe('saved')
  })

  it('overlapping edit → conflict status, then resolve saves', async () => {
    const a = adapter()
    a.load.mockResolvedValueOnce({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    editTitle(0, 'mine')
    a.load.mockResolvedValueOnce({ text: yaml(coll(link('l_aaaaaaa1', 'theirs'), link('l_aaaaaaa2'))), version: 'v2' })
    a.save.mockRejectedValueOnce(new StorageError('conflict', 'changed')).mockResolvedValueOnce({ version: 'v3' })
    await saveNow()
    expect(useLibrary.getState().status).toBe('conflict')
    const conflicts = getPendingConflicts()
    expect(conflicts).toHaveLength(1)
    await resolveConflicts({ [conflicts[0].key]: 'theirs' })
    expect(titles()).toEqual(['theirs', 'l_aaaaaaa2'])
    expect(a.save.mock.calls[1][1]).toBe('v2')
    expect(getPendingConflicts()).toHaveLength(0)
    expect(useLibrary.getState().status).toBe('saved')
  })

  it('network error → offline, retries when back online', async () => {
    const a = adapter()
    a.load.mockResolvedValueOnce({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    editTitle(0, 'mine')
    a.save.mockRejectedValueOnce(new StorageError('network', 'down')).mockResolvedValueOnce({ version: 'v2' })
    await saveNow()
    expect(useLibrary.getState().status).toBe('offline')
    window.dispatchEvent(new Event('online'))
    await vi.waitFor(() => expect(useLibrary.getState().status).toBe('saved'))
    expect(a.save).toHaveBeenCalledTimes(2)
  })

  it('read-only collections never save', async () => {
    const a = adapter(false)
    a.load.mockResolvedValueOnce({ text: yaml(base), version: null })
    await openSource(cfg)
    await saveNow()
    expect(a.save).not.toHaveBeenCalled()
  })

  it('debounces 3 edits within 2000 ms into one save', async () => {
    const a = adapter()
    a.load.mockResolvedValueOnce({ text: yaml(base), version: 'v1' })
    a.save.mockResolvedValue({ version: 'v2' })
    await openSource(cfg)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    for (const t of ['a', 'b', 'c']) {
      editTitle(0, t)
      scheduleSave()
      await vi.advanceTimersByTimeAsync(500)
    }
    expect(a.save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2000)
    vi.useRealTimers()
    await vi.waitFor(() => expect(useLibrary.getState().status).toBe('saved'))
    expect(a.save).toHaveBeenCalledTimes(1)
    expect(a.save.mock.calls[0][0]).toContain('title: c')
  })
})

describe('sync hardening', () => {
  const base = coll(link('l_aaaaaaa1'), link('l_aaaaaaa2'))
  const conflict = () => new StorageError('conflict', 'changed')

  it('keeps an encrypted remote encrypted even if cfg.encrypted is unset', async () => {
    const a = adapter()
    a.load.mockResolvedValueOnce({ text: await encrypt(yaml(base), 'pw'), version: 'v1' })
    a.save.mockResolvedValue({ version: 'v2' })
    await openSource(cfg, 'pw')
    editTitle(0, 'x')
    await saveNow()
    expect(isEncrypted(a.save.mock.calls[0][0])).toBe(true)
  })

  it('saves of an opened encrypted source reuse its derived key: no PBKDF2 per save', async () => {
    const a = adapter()
    a.load.mockResolvedValueOnce({ text: await encrypt(yaml(base), 'pw'), version: 'v1' })
    a.save.mockResolvedValueOnce({ version: 'v2' }).mockResolvedValueOnce({ version: 'v3' })
    await openSource(cfg, 'pw')
    const derive = vi.spyOn(crypto.subtle, 'deriveKey')
    editTitle(0, 'x')
    await saveNow()
    editTitle(0, 'y')
    await saveNow()
    expect(a.save).toHaveBeenCalledTimes(2)
    expect(isEncrypted(a.save.mock.calls[1][0])).toBe(true)
    expect(derive).not.toHaveBeenCalled()
    derive.mockRestore()
  })

  it('a slower earlier open does not take over the later one', async () => {
    const slow: SourceConfig = { ...cfg, id: `${cfg.id}-slow` }
    await setToken(slow.id, 'tok', 'pw') // decrypting it on open is slow (PBKDF2)
    const aSlow = adapter()
    aSlow.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    fake.byId[slow.id] = aSlow
    const a = adapter()
    a.load.mockResolvedValue({ text: yaml(coll(link('l_bbbbbbb1'))), version: 'w1' })
    a.save.mockResolvedValue({ version: 'w2' })
    const first = openSource(slow, 'pw')
    await openSource(cfg)
    await first
    expect(titles()).toEqual(['l_bbbbbbb1'])
    editTitle(0, 'x')
    await saveNow()
    expect(a.save).toHaveBeenCalledTimes(1)
    expect(aSlow.save).not.toHaveBeenCalled()
  })

  it('keeps edits made while conflicts are pending', async () => {
    const a = adapter()
    a.load.mockResolvedValueOnce({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    editTitle(0, 'mine')
    a.load.mockResolvedValueOnce({ text: yaml(coll(link('l_aaaaaaa1', 'theirs'), link('l_aaaaaaa2'))), version: 'v2' })
    a.save.mockRejectedValueOnce(conflict()).mockResolvedValueOnce({ version: 'v3' })
    await saveNow()
    editTitle(1, 'later')
    await resolveConflicts({ [getPendingConflicts()[0].key]: 'theirs' })
    expect(titles()).toEqual(['theirs', 'later'])
    expect(useLibrary.getState().status).toBe('saved')
  })

  it('saves an edit made during an in-flight save', async () => {
    const a = adapter()
    a.load.mockResolvedValueOnce({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    let finish!: (v: { version: string }) => void
    a.save.mockReturnValueOnce(new Promise((r) => (finish = r))).mockResolvedValueOnce({ version: 'v3' })
    editTitle(0, 'one')
    const p = saveNow()
    await vi.waitFor(() => expect(a.save).toHaveBeenCalledTimes(1))
    editTitle(0, 'two')
    finish({ version: 'v2' })
    await p
    expect(a.save).toHaveBeenCalledTimes(2)
    expect(a.save.mock.calls[1][1]).toBe('v2')
    expect(a.save.mock.calls[1][0]).toContain('title: two')
    expect(useLibrary.getState().status).toBe('saved')
  })

  it('encrypted token without passphrase locks', async () => {
    await setToken(cfg.id, 'tok', 'pw')
    const a = adapter()
    await openSource(cfg)
    expect(useLibrary.getState().status).toBe('locked')
    expect(a.load).not.toHaveBeenCalled()
  })

  it('ignores a corrupt cache and uses the remote', async () => {
    await writeCache(cfg.id, 'groups: [unclosed', 'v0')
    const a = adapter()
    a.load.mockResolvedValueOnce({ text: yaml(base), version: 'v1' })
    await openSource(cfg)
    expect(titles()).toEqual(['l_aaaaaaa1', 'l_aaaaaaa2'])
    expect(useLibrary.getState().status).toBe('saved')
    const [key] = await corruptKeys(cfg.id)
    expect(await get(key)).toMatchObject({ text: 'groups: [unclosed' })
  })
})

describe('saveTo', () => {
  it('writes the current library over the target and makes it the session', async () => {
    useLibrary.getState().load(coll(link('l_keepme01', 'kept')))
    const a = adapter()
    a.load.mockResolvedValueOnce({ text: yaml(coll()), version: 'v7' })
    a.save.mockResolvedValueOnce({ version: 'v8' })
    await saveTo(cfg)
    expect(a.save).toHaveBeenCalledTimes(1)
    expect(a.save.mock.calls[0][0]).toContain('title: kept')
    expect(a.save.mock.calls[0][1]).toBe('v7')
    expect(useLibrary.getState().status).toBe('saved')
    expect(await readCache(cfg.id)).toMatchObject({ version: 'v8' })
  })

  it('creates a missing target and encrypts when asked', async () => {
    cfg = { ...cfg, encrypted: true }
    useLibrary.getState().load(coll(link('l_keepme01')))
    const a = adapter()
    a.load.mockRejectedValueOnce(new StorageError('not-found', 'Not found'))
    a.save.mockResolvedValueOnce({ version: 'v1' })
    await saveTo(cfg, 'pw')
    expect(a.save.mock.calls[0][1]).toBeNull()
    expect(isEncrypted(a.save.mock.calls[0][0])).toBe(true)
  })

  it('throws when the target cannot be reached', async () => {
    adapter().load.mockRejectedValueOnce(new StorageError('auth', 'Access denied'))
    await expect(saveTo(cfg)).rejects.toMatchObject({ code: 'auth' })
  })
})
