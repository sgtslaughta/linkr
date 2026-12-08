/** Shared fixtures for the sync tests (test-only; nothing in the app imports this). */
import { expect, vi } from 'vitest'
import { emptyCollection, type Collection, type Group, type Link } from '../model/types'
import { serializeCollection } from '../model/yaml'
import { useLibrary } from '../store/library'
import { readCache } from './sources'
import type { Loaded, StorageAdapter } from './types'

export const T0 = '2026-01-01T00:00:00.000Z'
export const link = (id: string, title = id): Link => ({ id, url: `https://${id}.test`, title, added: T0, updated: T0 })
export const coll = (...links: Link[]): Collection => {
  const g: Group = { id: 'g_aaaaaaaa', name: 'G', added: T0, updated: T0, links, groups: [] }
  return { ...emptyCollection(), groups: [g] }
}
export const yaml = (c: Collection) => serializeCollection(c)
export const titles = () => useLibrary.getState().collection.groups[0]?.links.map((l) => l.title)
export const editTitle = (i: number, title: string) =>
  useLibrary.getState().edit((d) => {
    d.groups[0].links[i].title = title
  })
export const base = coll(link('l_aaaaaaa1'), link('l_aaaaaaa2'))

/** A mock adapter, installed as `fake.adapter` for the mocked registry to hand out. */
export function mockAdapter(fake: { adapter: StorageAdapter }) {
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
export const closeTab = () => {
  useLibrary.getState().load(emptyCollection())
  useLibrary.getState().setStatus('idle')
}

export const draftSaved = (id: string) =>
  vi.waitFor(async () => expect((await readCache(id))?.dirty).toBe(true), { timeout: 3000 })

/** A save that lands when the test says so (a never-landing one would block the shared save queue). */
export function hold() {
  let release!: (v: { version: string }) => void
  const promise = new Promise<{ version: string }>((r) => (release = r))
  return { promise, release }
}
