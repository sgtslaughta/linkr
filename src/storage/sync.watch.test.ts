import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { get } from 'idb-keyval'
import { encrypt } from '../crypto/crypto'
import { useLibrary } from '../store/library'
import { closeSession, flush, openSource, saveNow } from './sync'
import { StorageError, type Loaded, type SourceConfig, type StorageAdapter } from './types'
import { base, closeTab, coll, editTitle, link, mockAdapter, titles, yaml } from './testkit'

const fake = vi.hoisted(() => ({ adapter: null as unknown as StorageAdapter }))
vi.mock('./registry', () => ({ createAdapter: () => fake.adapter }))

let vis: DocumentVisibilityState = 'visible'
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => vis })
const setVisible = (v: DocumentVisibilityState) => {
  vis = v
  document.dispatchEvent(new Event('visibilitychange'))
}

/** A watched source: `peek` reports the remote version, `remote` is what load returns. */
function watched(autosave = true) {
  const a = Object.assign(mockAdapter(fake), { autosave, peek: vi.fn(async (): Promise<string | null> => remote.version) })
  const remote = { text: yaml(base), version: 'v1' }
  a.load.mockImplementation(async () => ({ ...remote }))
  a.save.mockImplementation(async (text) => {
    Object.assign(remote, { text, version: `${remote.version}+` })
    return { version: remote.version }
  })
  return { a, remote }
}
const theirs = yaml(coll(link('l_aaaaaaa1'), link('l_aaaaaaa2', 'theirs')))
const tick = (ms = 30_000) => vi.advanceTimersByTime(ms)
const status = () => useLibrary.getState().status
const settle = () => new Promise((r) => setTimeout(r, 20))
/** The n-th peek happened and its check finished (a check in flight skips ticks). */
const peeked = async (a: { peek: ReturnType<typeof vi.fn> }, n: number) => {
  await vi.waitFor(() => expect(a.peek).toHaveBeenCalledTimes(n))
  await settle()
}

let n = 0
let cfg: SourceConfig
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  vis = 'visible'
  cfg = { id: `w${n++}`, name: 'Team', kind: 'file' }
  closeTab()
})
afterEach(async () => {
  await closeSession()
  vi.useRealTimers()
})

describe('watching a source for outside changes', () => {
  it('a clean library reloads silently every 30 s when the source changed', async () => {
    const { a, remote } = watched()
    await openSource(cfg)
    tick()
    await peeked(a, 1)
    expect(a.load).toHaveBeenCalledTimes(1) // unchanged → nothing loaded
    Object.assign(remote, { text: theirs, version: 'v2' })
    tick()
    await vi.waitFor(() => expect(titles()).toEqual(['l_aaaaaaa1', 'theirs']))
    expect(useLibrary.getState()).toMatchObject({ status: 'saved', statusMessage: 'Updated from Team' })
    expect(a.save).not.toHaveBeenCalled()
  })

  it('unsaved edits are 3-way merged with the outside change, then saved against it', async () => {
    const { a, remote } = watched()
    await openSource(cfg)
    editTitle(0, 'mine')
    Object.assign(remote, { text: theirs, version: 'v2' })
    tick()
    await vi.waitFor(() => expect(a.save).toHaveBeenCalled())
    expect(a.save.mock.calls[0][1]).toBe('v2')
    expect(a.save.mock.calls[0][0]).toContain('title: mine')
    expect(a.save.mock.calls[0][0]).toContain('title: theirs')
    await vi.waitFor(() => expect(status()).toBe('saved'))
    expect(titles()).toEqual(['mine', 'theirs'])
  })

  it('an edit made while the outside change loads stays unsaved, then is saved — never "Updated from"', async () => {
    const { a, remote } = watched()
    await openSource(cfg)
    Object.assign(remote, { text: theirs, version: 'v2' })
    let release!: (l: Loaded) => void
    a.load.mockImplementationOnce(() => new Promise((r) => (release = r)))
    tick()
    await vi.waitFor(() => expect(a.load).toHaveBeenCalledTimes(2))
    editTitle(0, 'mine')
    release({ ...remote })
    await vi.waitFor(() => expect(a.save).toHaveBeenCalled())
    expect(a.save.mock.calls[0][0]).toContain('title: mine')
    expect(useLibrary.getState().statusMessage).not.toBe('Updated from Team')
  })

  it('an encrypted source reloads an outside change and keeps no plaintext on the device', async () => {
    cfg = { ...cfg, encrypted: true }
    const { remote } = watched()
    remote.text = await encrypt(yaml(base), 'pw')
    await openSource(cfg, 'pw')
    Object.assign(remote, { text: await encrypt(theirs, 'pw'), version: 'v2' })
    tick()
    await vi.waitFor(() => expect(titles()).toEqual(['l_aaaaaaa1', 'theirs']), { timeout: 5000 })
    await settle()
    expect(JSON.stringify(await get(`cache:${cfg.id}`))).not.toContain('theirs')
  }, 15000)

  it('a reload never hides a warning the user still needs', async () => {
    const { remote } = watched()
    await openSource(cfg)
    useLibrary.getState().setStatus('error', 'Unsaved edits to Team on this device were set aside.')
    Object.assign(remote, { text: theirs, version: 'v2' })
    tick()
    await vi.waitFor(() => expect(titles()).toEqual(['l_aaaaaaa1', 'theirs']))
    await settle()
    expect(useLibrary.getState()).toMatchObject({ status: 'error', statusMessage: expect.stringContaining('set aside') })
  })

  it('stops polling while hidden; visible/focus check again, at most once per 10 s', async () => {
    const { a } = watched()
    await openSource(cfg)
    setVisible('hidden')
    tick(120_000)
    await settle()
    expect(a.peek).not.toHaveBeenCalled()
    setVisible('visible')
    await peeked(a, 1)
    window.dispatchEvent(new Event('focus')) // tab switch fires both: one peek
    await settle()
    expect(a.peek).toHaveBeenCalledTimes(1)
    tick(10_000)
    window.dispatchEvent(new Event('focus'))
    await peeked(a, 2)
    tick(20_000)
    await peeked(a, 3)
  })

  it('never polls a source that only downloads on save', async () => {
    const { a } = watched(false)
    await openSource(cfg)
    tick(120_000)
    window.dispatchEvent(new Event('focus'))
    await settle()
    expect(a.peek).not.toHaveBeenCalled()
  })

  it('peek failures are quiet and back off to 2 minutes after 3 in a row', async () => {
    const { a } = watched()
    await openSource(cfg)
    a.peek.mockRejectedValue(new StorageError('network', 'down'))
    for (let i = 1; i <= 3; i++) {
      tick()
      await peeked(a, i)
    }
    await settle()
    expect(status()).toBe('saved')
    tick(90_000)
    await settle()
    expect(a.peek).toHaveBeenCalledTimes(3)
    tick(30_000)
    await peeked(a, 4)
    a.peek.mockResolvedValue('v1')
    tick(120_000)
    await peeked(a, 5)
    await settle()
    tick()
    await peeked(a, 6) // success → every 30 s again
  })

  it('a file that stays missing for 3 checks says so once', async () => {
    const { a } = watched()
    await openSource(cfg)
    const gone = "Can't find links.yaml: it may have moved"
    a.peek.mockRejectedValue(new StorageError('not-found', gone))
    for (let i = 1; i <= 2; i++) {
      tick()
      await peeked(a, i)
    }
    await settle()
    expect(status()).toBe('saved')
    tick()
    await vi.waitFor(() => expect(useLibrary.getState()).toMatchObject({ status: 'error', statusMessage: gone }))
  })

  it('a hung peek never blocks a save or flush', async () => {
    const { a } = watched()
    await openSource(cfg)
    a.peek.mockImplementation(() => new Promise(() => {}))
    tick()
    await peeked(a, 1)
    editTitle(0, 'mine')
    await saveNow()
    await flush()
    expect(a.save).toHaveBeenCalledTimes(1)
    expect(status()).toBe('saved')
  })

  it('a peek that hangs for 10 s counts as a failure and the next tick checks again', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] })
    const { a } = watched()
    await openSource(cfg)
    a.peek.mockImplementationOnce(() => new Promise(() => {}))
    tick()
    await vi.waitFor(() => expect(a.peek).toHaveBeenCalledTimes(1))
    await vi.advanceTimersByTimeAsync(10_000) // times out: the check is over
    await vi.advanceTimersByTimeAsync(20_000)
    expect(a.peek).toHaveBeenCalledTimes(2)
  })

  it('a peek that started before our own save never reloads it (undo kept)', async () => {
    const { a } = watched()
    await openSource(cfg)
    let answer!: (v: string) => void
    a.peek.mockImplementationOnce(() => new Promise((r) => (answer = r)))
    tick()
    await vi.waitFor(() => expect(a.peek).toHaveBeenCalledTimes(1))
    editTitle(0, 'mine')
    await saveNow()
    answer('v1') // the version before our save
    await settle()
    expect(a.load).toHaveBeenCalledTimes(1)
    expect(useLibrary.getState()).toMatchObject({ canUndo: true, statusMessage: '' })
  })

  it('a missing file that comes back clears "Can\'t find"', async () => {
    const { a } = watched()
    await openSource(cfg)
    const gone = "Can't find links.yaml: it may have moved"
    a.peek.mockRejectedValue(new StorageError('not-found', gone))
    for (let i = 1; i <= 3; i++) {
      tick()
      await peeked(a, i)
    }
    expect(useLibrary.getState().statusMessage).toBe(gone)
    a.peek.mockResolvedValue('v1')
    tick(120_000) // backed off after 3 failures
    await peeked(a, 4)
    expect(useLibrary.getState()).toMatchObject({ status: 'saved', statusMessage: '' })
  })

  it('an outside change that cannot be read is reported after 3 tries, then checked every 2 min', async () => {
    const { a, remote } = watched()
    await openSource(cfg)
    Object.assign(remote, { text: 'groups: [unclosed', version: 'v2' })
    for (let i = 1; i <= 3; i++) {
      tick()
      await vi.waitFor(() => expect(a.load).toHaveBeenCalledTimes(1 + i))
      await settle()
    }
    expect(useLibrary.getState()).toMatchObject({ status: 'error', statusMessage: expect.stringMatching(/^Can't read Team: /) })
    expect(titles()).toEqual(['l_aaaaaaa1', 'l_aaaaaaa2'])
    tick(90_000)
    await settle()
    expect(a.load).toHaveBeenCalledTimes(4)
    Object.assign(remote, { text: theirs, version: 'v3' })
    tick(30_000)
    await vi.waitFor(() => expect(titles()).toEqual(['l_aaaaaaa1', 'theirs']))
    await settle()
    expect(useLibrary.getState()).toMatchObject({ status: 'saved', statusMessage: 'Updated from Team' })
  })

  it('stops when the session closes', async () => {
    const { a } = watched()
    await openSource(cfg)
    await closeSession()
    tick(120_000)
    window.dispatchEvent(new Event('focus'))
    await settle()
    expect(a.peek).not.toHaveBeenCalled()
  })
})

