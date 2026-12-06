import { beforeEach, describe, expect, it, vi } from 'vitest'
import { get } from 'idb-keyval'
import { encrypt, isEncrypted } from '../crypto/crypto'
import { serializeCollection } from '../model/yaml'
import { emptyCollection, type Collection, type Group, type Link } from '../model/types'
import { useLibrary } from '../store/library'
import { readCache } from './sources'
import { grantFileAccess, needsFileAccess, openSource, saveNow } from './sync'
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
})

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
    expect(useLibrary.getState().status).not.toBe('saved')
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
