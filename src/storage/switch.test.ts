import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clear, get, set } from 'idb-keyval'
import { decrypt, encrypt, isEncrypted } from '../crypto/crypto'
import { serializeCollection } from '../model/yaml'
import { emptyCollection, type Collection, type Group, type Link } from '../model/types'
import { useLibrary } from '../store/library'
import { activate, boot, encryptActive, forget, navCollapseKey, repoRisk, saveDraftHere, UNKNOWN_REPO, useSources } from './connect'
import { getActive, listSources, saveSource, setActive, setToken } from './sources'
import { closeSession, encryptSession, flush, openSource, saveNow, saveTo } from './sync'
import { parse } from 'yaml'
import { StorageError, type Loaded, type SourceConfig, type StorageAdapter } from './types'

const fake = vi.hoisted(() => ({ byId: {} as Record<string, StorageAdapter>, failCache: false }))
vi.mock('./sources', async (orig) => {
  const m = await orig<typeof import('./sources')>()
  const writeCache: typeof m.writeCache = async (...a) => {
    if (fake.failCache) throw new Error('quota')
    return m.writeCache(...a)
  }
  return { ...m, writeCache }
})
vi.mock('./registry', () => ({ createAdapter: (c: SourceConfig) => fake.byId[c.id] }))

const T0 = '2026-01-01T00:00:00.000Z'
const link = (id: string, title = id): Link => ({ id, url: `https://${id}.test`, title, added: T0, updated: T0 })
const coll = (...links: Link[]): Collection => {
  const g: Group = { id: 'g_aaaaaaaa', name: 'G', added: T0, updated: T0, links, groups: [] }
  return { ...emptyCollection(), groups: [g] }
}
const yaml = serializeCollection
const base = coll(link('l_aaaaaaa1'), link('l_aaaaaaa2'))
const editTitle = (i: number, title: string) =>
  useLibrary.getState().edit((d) => {
    d.groups[0].links[i].title = title
  })

function adapter(id: string) {
  const a = { label: id, canWrite: true, load: vi.fn<() => Promise<Loaded>>(), save: vi.fn<StorageAdapter['save']>() }
  fake.byId[id] = a
  return a
}
const src = (id: string, extra: Partial<SourceConfig> = {}) => ({ id, name: id, kind: 'gist', gistId: 'x', ...extra }) as SourceConfig

/** Two saved sources; `a` active, opened, with an unsaved edit. */
async function twoSources() {
  const a = adapter('a')
  const b = adapter('b')
  await saveSource(src('a'))
  await saveSource(src('b'))
  await setActive('a')
  a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
  b.load.mockResolvedValue({ text: yaml(coll(link('l_bbbbbbb1', 'from b'))), version: 'w1' })
  await boot()
  editTitle(0, 'unsaved')
  return { a, b }
}

beforeEach(async () => {
  await clear()
  fake.byId = {}
  fake.failCache = false
  useLibrary.getState().load(emptyCollection())
  useLibrary.getState().setStatus('idle')
})

describe('switching never loses edits', () => {
  it('activate saves edits made just before switching', async () => {
    const { a, b } = await twoSources()
    a.save.mockResolvedValue({ version: 'v2' })
    await activate(src('b'))
    expect(a.save.mock.calls[0][0]).toContain('title: unsaved')
    expect(b.load).toHaveBeenCalled()
    expect(await getActive()).toBe('b')
  })

  it('activate aborts, naming the cause, when that save fails', async () => {
    const { a, b } = await twoSources()
    a.save.mockRejectedValue(new StorageError('auth', 'Access denied'))
    await expect(activate(src('b'))).rejects.toThrow(/not saved to a/)
    expect(await getActive()).toBe('a')
    expect(b.load).not.toHaveBeenCalled()
  })

  it('activate(cfg, true) skips the save; the edit waits in the device cache and returns on reopening', async () => {
    const { a, b } = await twoSources()
    await activate(src('b'), true)
    expect(a.save).not.toHaveBeenCalled()
    expect(b.load).toHaveBeenCalled()
    a.save.mockResolvedValue({ version: 'v2' })
    await activate(src('a'))
    expect(useLibrary.getState().collection.groups[0].links[0].title).toBe('unsaved')
    expect(useLibrary.getState().status).toBe('unsaved')
  })

  it('switching without saving stays put, naming why, when the device cache refuses the edits', async () => {
    const { a, b } = await twoSources()
    fake.failCache = true
    await expect(activate(src('b'), true)).rejects.toThrow(/Couldn't keep your edits on this device: .*Save first or choose Discard\./)
    expect(b.load).not.toHaveBeenCalled()
    expect(await getActive()).toBe('a')
    expect(useLibrary.getState().collection.groups[0].links[0].title).toBe('unsaved')
    fake.failCache = false
    a.save.mockResolvedValue({ version: 'v2' })
    await flush() // the session is intact: saving still works
    expect(a.save).toHaveBeenCalled()
  })

  it('flush throws while conflicts are pending', async () => {
    const { a } = await twoSources()
    a.load.mockResolvedValue({ text: yaml(coll(link('l_aaaaaaa1', 'theirs'), link('l_aaaaaaa2'))), version: 'v2' })
    a.save.mockRejectedValueOnce(new StorageError('conflict', 'changed'))
    await expect(flush()).rejects.toThrow(/conflicts/)
  })

  it('forget(active) refuses on a failed save, and force closes the session', async () => {
    const { a } = await twoSources()
    a.save.mockRejectedValue(new StorageError('network', 'Network error'))
    await expect(forget('a')).rejects.toThrow(/not saved/)
    expect((await listSources()).map((s) => s.id)).toContain('a')
    await forget('a', true)
    const calls = a.save.mock.calls.length
    await saveNow()
    expect(a.save.mock.calls.length).toBe(calls)
    expect(useSources.getState().activeId).toBeNull()
  })

  it('forget drops that library\'s collapsed-groups state on this device', async () => {
    await twoSources()
    localStorage.setItem(navCollapseKey('b'), '["g_x"]')
    localStorage.setItem(navCollapseKey('a'), '["g_y"]')
    await forget('b')
    expect(localStorage.getItem(navCollapseKey('b'))).toBeNull()
    expect(localStorage.getItem(navCollapseKey('a'))).toBe('["g_y"]')
  })
})

describe('saveTo', () => {
  it('refuses to write plaintext over an encrypted remote', async () => {
    const t = adapter('t')
    useLibrary.getState().load(base)
    t.load.mockResolvedValue({ text: await encrypt(yaml(coll()), 'pw'), version: 'v1' })
    await expect(saveTo(src('t'))).rejects.toThrow(/encrypted/)
    await expect(saveTo(src('t'), 'nope')).rejects.toThrow('Wrong passphrase')
    expect(t.save).not.toHaveBeenCalled()
    t.save.mockResolvedValue({ version: 'v2' })
    expect(await saveTo(src('t'), 'pw')).toEqual({ encrypted: true })
    expect(isEncrypted(t.save.mock.calls[0][0])).toBe(true)
  })

  it('throws on a failed write and keeps the previous session', async () => {
    const { a } = await twoSources()
    const t = adapter('t')
    t.load.mockRejectedValue(new StorageError('not-found', 'Not found'))
    t.save.mockRejectedValue(new StorageError('auth', 'Access denied'))
    await expect(saveTo(src('t'))).rejects.toMatchObject({ code: 'auth' })
    a.save.mockResolvedValue({ version: 'v2' })
    await saveNow()
    expect(a.save.mock.calls.at(-1)?.[0]).toContain('title: unsaved')
  })
})

describe('saveDraftHere', () => {
  it('remembers nothing when the write fails', async () => {
    const t = adapter('s_new00001')
    t.load.mockRejectedValue(new StorageError('not-found', 'Not found'))
    t.save.mockRejectedValue(new StorageError('auth', 'Access denied'))
    useLibrary.getState().load(base)
    await expect(saveDraftHere({ cfg: src('s_new00001'), token: 'tok' })).rejects.toThrow(/rejected this token/)
    expect(await listSources()).toEqual([])
    expect(await get('token:s_new00001')).toBeUndefined()
    expect(await getActive()).toBeNull()
  })

  it('records an encrypted target as encrypted, token included', async () => {
    const t = adapter('s_enc00001')
    t.load.mockResolvedValue({ text: await encrypt(yaml(coll()), 'pw'), version: 'v1' })
    t.save.mockResolvedValue({ version: 'v2' })
    useLibrary.getState().load(base)
    await saveDraftHere({ cfg: src('s_enc00001'), token: 'tok', passphrase: 'pw' })
    expect(await listSources()).toEqual([expect.objectContaining({ id: 's_enc00001', encrypted: true })])
    expect(isEncrypted((await get<string>('token:s_enc00001'))!)).toBe(true)
  })
})

describe('encryption', () => {
  it('encryptActive merges a remote change instead of overwriting it', async () => {
    const a = adapter('a')
    await saveSource(src('a'))
    await setToken('a', 'tok')
    await setActive('a')
    a.load.mockResolvedValueOnce({ text: yaml(base), version: 'v1' })
    await boot()
    a.load.mockResolvedValueOnce({ text: yaml(coll(link('l_aaaaaaa1'), link('l_aaaaaaa2', 'other device'))), version: 'v2' })
    a.save.mockRejectedValueOnce(new StorageError('conflict', 'changed')).mockResolvedValueOnce({ version: 'v3' })
    await encryptActive('passphrase1')
    const written = a.save.mock.calls[1][0]
    expect(isEncrypted(written)).toBe(true)
    expect(await decrypt(written, 'passphrase1')).toContain('other device')
    expect((await listSources())[0]).toMatchObject({ encrypted: true })
    expect(isEncrypted((await get<string>('token:a'))!)).toBe(true)
  })

  it('removing a source that is not in use forgets its cached key only', async () => {
    await saveSource(src('a'))
    await saveSource(src('b'))
    useSources.setState({ activeId: 'b' })
    await encrypt('x', 'pw', 'a')
    await encrypt('x', 'pw', 'b')
    const derive = vi.spyOn(crypto.subtle, 'deriveKey')
    await forget('a')
    await encrypt('x', 'pw', 'b')
    expect(derive).not.toHaveBeenCalled() // b kept: no closeSession
    await encrypt('x', 'pw', 'a')
    expect(derive).toHaveBeenCalledTimes(1)
    derive.mockRestore()
  })

  it('closing the session forgets every cached key', async () => {
    await encrypt('x', 'pw', 'a')
    const derive = vi.spyOn(crypto.subtle, 'deriveKey')
    await closeSession()
    await encrypt('x', 'pw', 'a')
    expect(derive).toHaveBeenCalledTimes(1)
    derive.mockRestore()
  })

  it('encrypting the active source starts a new salt, whatever was cached', async () => {
    const a = adapter('a')
    await saveSource(src('a'))
    await setActive('a')
    a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    await boot()
    const old = parse(await encrypt('x', 'passphrase1', 'a')) as { salt: string }
    a.save.mockResolvedValue({ version: 'v2' })
    await encryptActive('passphrase1')
    expect((parse(a.save.mock.calls[0][0]) as { salt: string }).salt).not.toBe(old.salt)
  })

  it('encryptActive records nothing when the write fails', async () => {
    const a = adapter('a')
    await saveSource(src('a'))
    await setActive('a')
    a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
    await boot()
    a.save.mockRejectedValue(new StorageError('network', 'Network error'))
    await expect(encryptActive('passphrase1')).rejects.toThrow()
    expect((await listSources())[0].encrypted).toBeUndefined()
    a.save.mockResolvedValue({ version: 'v2' })
    editTitle(0, 'later')
    await saveNow()
    expect(isEncrypted(a.save.mock.calls.at(-1)![0])).toBe(false)
  })

  it('encryptSession needs an opened source', async () => {
    await openSource(src('none'), undefined).catch(() => {})
    await expect(encryptSession('pw')).rejects.toThrow(/Open the source/)
  })

  it('an envelope found in a plain source is persisted as encrypted', async () => {
    const a = adapter('e')
    await saveSource(src('e'))
    await setToken('e', 'tok')
    await setActive('e')
    await set('pass:e', 'pw')
    a.load.mockResolvedValue({ text: await encrypt(yaml(base), 'pw'), version: 'v1' })
    await boot()
    expect((await listSources())[0]).toMatchObject({ encrypted: true })
    expect(isEncrypted((await get<string>('token:e'))!)).toBe(true)
  })
})

it('repoRisk fails closed when the check errors', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))))
  const cfg = { id: 'r', name: 'r', kind: 'github-file', owner: 'o', repo: 'r', path: 'linkr.yaml', branch: 'main' } as const
  expect(await repoRisk(cfg, 'tok')).toBe(UNKNOWN_REPO)
  expect(await repoRisk({ ...cfg, encrypted: true }, 'tok')).toBeNull()
  vi.unstubAllGlobals()
})
