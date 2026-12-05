import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { encrypt } from '../crypto/crypto'
import { serializeCollection } from '../model/yaml'
import { emptyCollection, type Collection, type Group, type Link } from '../model/types'
import { useLibrary } from '../store/library'
import { readCache, writeCache } from './sources'
import { getPendingConflicts, openSource, resolveConflicts, saveNow, scheduleSave } from './sync'
import { StorageError, type Loaded, type SourceConfig, type StorageAdapter } from './types'

const fake = vi.hoisted(() => ({ adapter: null as unknown as StorageAdapter }))
vi.mock('./registry', () => ({ createAdapter: () => fake.adapter }))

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
