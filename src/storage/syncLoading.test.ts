import { beforeEach, describe, expect, it, vi } from 'vitest'
import { serializeCollection } from '../model/yaml'
import { emptyCollection } from '../model/types'
import { useLibrary } from '../store/library'
import { writeCache } from './sources'
import { closeSession, openSource, saveTo } from './sync'
import { useToasts } from '../ui/kit/toast'
import { StorageError, type Loaded, type SourceConfig, type StorageAdapter } from './types'

const fake = vi.hoisted(() => ({ adapter: null as unknown as StorageAdapter }))
vi.mock('./registry', () => ({ createAdapter: () => fake.adapter }))

let n = 0
let cfg: SourceConfig
const st = () => useLibrary.getState()
const adapter = () => {
  const a = { label: 'fake', canWrite: true, load: vi.fn<() => Promise<Loaded>>(), save: vi.fn<StorageAdapter['save']>() }
  fake.adapter = a
  return a
}

beforeEach(async () => {
  cfg = { id: `ld${n++}`, name: 'test', kind: 'gist', gistId: 'x' }
  await closeSession()
  st().load(emptyCollection())
  st().setStatus('idle')
})

describe('loading flag through openSource', () => {
  it('a cache miss is loading until the source loads', async () => {
    let resolve!: (l: Loaded) => void
    adapter().load.mockReturnValue(new Promise((r) => (resolve = r)))
    const done = openSource(cfg)
    await vi.waitFor(() => expect(st().loading).toBe(true))
    resolve({ text: serializeCollection(emptyCollection()), version: 'v1' })
    await done
    expect(st().loading).toBe(false)
    expect(st().openFailed).toBe(false)
  })

  it('a cache hit never shows the skeleton', async () => {
    await writeCache(cfg.id, serializeCollection(emptyCollection()), 'v1')
    adapter().load.mockReturnValue(new Promise(() => {}))
    void openSource(cfg)
    await new Promise((r) => setTimeout(r, 30))
    expect(st().loading).toBe(false)
  })

  it('a rejected load ends loading and marks the open as failed', async () => {
    adapter().load.mockRejectedValue(new StorageError('network', 'down'))
    await openSource(cfg)
    expect(st().loading).toBe(false)
    expect(st().openFailed).toBe(true)
  })

  it('opening again clears the failure first', async () => {
    adapter().load.mockRejectedValueOnce(new StorageError('network', 'down'))
    await openSource(cfg)
    let resolve!: (l: Loaded) => void
    fake.adapter.load = vi.fn(() => new Promise<Loaded>((r) => (resolve = r)))
    const done = openSource(cfg)
    await vi.waitFor(() => expect(st().loading).toBe(true))
    expect(st().openFailed).toBe(false)
    resolve({ text: serializeCollection(emptyCollection()), version: 'v1' })
    await done
    expect(st().openFailed).toBe(false)
  })

  it('closing the session mid-open clears loading, and the late rejection changes nothing', async () => {
    let reject!: (e: unknown) => void
    adapter().load.mockReturnValue(new Promise((_, r) => (reject = r)))
    const done = openSource(cfg)
    await vi.waitFor(() => expect(st().loading).toBe(true))
    await closeSession()
    expect(st().loading).toBe(false)
    reject(new StorageError('network', 'down'))
    await done
    expect(st().loading).toBe(false)
    expect(st().openFailed).toBe(false)
  })

  it('a superseded open does not leave loading behind', async () => {
    let first!: (l: Loaded) => void
    adapter().load.mockReturnValueOnce(new Promise((r) => (first = r)))
    const a = openSource(cfg)
    await vi.waitFor(() => expect(st().loading).toBe(true))
    await writeCache('other', serializeCollection(emptyCollection()), 'v1')
    fake.adapter.load = vi.fn(() => new Promise<Loaded>(() => {}))
    void openSource({ ...cfg, id: 'other' })
    await new Promise((r) => setTimeout(r, 30))
    expect(st().loading).toBe(false) // the second open had a cached copy and cleared the first's flag
    first({ text: serializeCollection(emptyCollection()), version: 'v1' })
    await a
    expect(st().loading).toBe(false)
  })

  it('saving the library to a source clears a failed open', async () => {
    adapter().load.mockRejectedValue(new StorageError('network', 'down'))
    await openSource(cfg)
    expect(st().openFailed).toBe(true)
    const other: SourceConfig = { id: 'target', name: 'target', kind: 'gist', gistId: 'y' }
    const a = adapter()
    a.load.mockRejectedValue(new StorageError('not-found', 'none'))
    a.save.mockResolvedValue({ version: 'v1' })
    await saveTo(other)
    expect(st().openFailed).toBe(false)
    expect(st().loading).toBe(false)
  })

  it('an edit refused while blocked says so once', () => {
    useToasts.setState({ items: [] })
    st().setOpenFailed(true)
    st().edit((d) => void d.groups.push({ id: 'g_x', name: 'x', added: '', updated: '', links: [], groups: [] }))
    st().edit((d) => void d.groups.pop())
    expect(st().collection.groups).toHaveLength(0)
    expect(useToasts.getState().items.map((t) => t.message)).toEqual(['Available once your library has opened.'])
    st().setOpenFailed(false)
    st().setOpenFailed(true)
    st().edit(() => {})
    expect(useToasts.getState().items).toHaveLength(2)
    st().setOpenFailed(false)
  })
})
