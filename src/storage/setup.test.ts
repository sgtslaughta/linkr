import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clear } from 'idb-keyval'
import { emptyCollection } from '../model/types'
import { parseCollection } from '../model/yaml'
import { useLibrary } from '../store/library'
import { boot, useSources } from './connect'
import { finishSetup } from './setup'
import { getActive, saveSource, setActive } from './sources'
import { flush } from './sync'
import { base, coll, link, yaml } from './testkit'
import type { Loaded, SourceConfig, StorageAdapter } from './types'

const fake = vi.hoisted(() => ({ byId: {} as Record<string, StorageAdapter> }))
vi.mock('./registry', () => ({ createAdapter: (c: SourceConfig) => fake.byId[c.id] }))

function adapter(id: string) {
  const a = { label: id, canWrite: true, load: vi.fn<() => Promise<Loaded>>(), save: vi.fn<StorageAdapter['save']>() }
  fake.byId[id] = a
  return a
}
const src = (id: string): SourceConfig => ({ id, name: id, kind: 'gist', gistId: 'x' })
const ids = () => useLibrary.getState().collection.groups.flatMap((g) => g.links.map((l) => l.id)).sort()
const savedIds = (text: string) => {
  const r = parseCollection(text)
  return r.ok ? r.collection.groups.flatMap((g) => g.links.map((l) => l.id)).sort() : []
}

beforeEach(async () => {
  await clear()
  fake.byId = {}
  useLibrary.getState().load(emptyCollection())
  useLibrary.getState().setStatus('idle')
  useSources.setState({ ready: false, sources: [], activeId: null, sample: false })
})

/** `a` active and loaded with two links; `b` holds one other link. */
async function setup() {
  const a = adapter('a')
  const b = adapter('b')
  a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
  b.load.mockResolvedValue({ text: yaml(coll(link('l_bbbbbbb1'))), version: 'w1' })
  b.save.mockImplementation(async () => ({ version: 'w2' }))
  await saveSource(src('a'))
  await setActive('a')
  await boot()
  return { a, b }
}

describe('first sync when both sides have data', () => {
  it('merge both: the union, saved there', async () => {
    const { b } = await setup()
    await finishSetup({ cfg: src('b') }, 'merge')
    expect(await getActive()).toBe('b')
    expect(ids()).toEqual(['l_aaaaaaa1', 'l_aaaaaaa2', 'l_bbbbbbb1'])
    await flush()
    expect(savedIds(b.save.mock.calls.at(-1)![0])).toEqual(['l_aaaaaaa1', 'l_aaaaaaa2', 'l_bbbbbbb1'])
    expect(b.save.mock.calls.at(-1)![1]).toBe('w1') // on top of what was there, never blind
  })
  it('use what’s there: replaces what is shown, writes nothing', async () => {
    const { b } = await setup()
    await finishSetup({ cfg: src('b') }, 'use')
    expect(ids()).toEqual(['l_bbbbbbb1'])
    await flush()
    expect(b.save).not.toHaveBeenCalled()
  })
  it('replace it with this library: writes the current library there', async () => {
    const { b } = await setup()
    await finishSetup({ cfg: src('b') }, 'replace')
    expect(savedIds(b.save.mock.calls[0][0])).toEqual(['l_aaaaaaa1', 'l_aaaaaaa2'])
    expect(ids()).toEqual(['l_aaaaaaa1', 'l_aaaaaaa2'])
    expect(await getActive()).toBe('b')
  })
})

describe('first sync when the source is empty', () => {
  it('create: a fresh empty library is written there (version null), then opened', async () => {
    const c = adapter('c')
    let stored: Loaded | null = null
    c.save.mockImplementation(async (text, v) => {
      expect(v).toBeNull()
      stored = { text, version: 'c1' }
      return { version: 'c1' }
    })
    c.load.mockImplementation(async () => stored!)
    await finishSetup({ cfg: { id: 'c', name: 'c', kind: 's3', endpoint: 'https://s3.test', bucket: 'b', key: 'k', region: 'r', pathStyle: true } }, 'create')
    expect(await getActive()).toBe('c')
    expect(ids()).toEqual([])
    expect(useLibrary.getState().readOnly).toBe(false)
  })
})
