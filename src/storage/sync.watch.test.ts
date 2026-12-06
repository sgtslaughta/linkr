import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLibrary } from '../store/library'
import { closeSession, openSource } from './sync'
import { StorageError, type SourceConfig, type StorageAdapter } from './types'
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
  const a = Object.assign(mockAdapter(fake), { autosave, peek: vi.fn(async () => remote.version) })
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

let n = 0
let cfg: SourceConfig
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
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
    await vi.waitFor(() => expect(a.peek).toHaveBeenCalledTimes(1))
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
    await vi.waitFor(() => expect(useLibrary.getState().status).toBe('saved'))
    expect(titles()).toEqual(['mine', 'theirs'])
  })

  it('stops polling while hidden; checks again when the tab becomes visible or gains focus', async () => {
    const { a } = watched()
    await openSource(cfg)
    setVisible('hidden')
    tick(120_000)
    await Promise.resolve()
    expect(a.peek).not.toHaveBeenCalled()
    setVisible('visible')
    await vi.waitFor(() => expect(a.peek).toHaveBeenCalledTimes(1))
    window.dispatchEvent(new Event('focus'))
    await vi.waitFor(() => expect(a.peek).toHaveBeenCalledTimes(2))
    tick()
    await vi.waitFor(() => expect(a.peek).toHaveBeenCalledTimes(3))
  })

  it('never polls a source that only downloads on save', async () => {
    const { a } = watched(false)
    await openSource(cfg)
    tick(120_000)
    window.dispatchEvent(new Event('focus'))
    await Promise.resolve()
    expect(a.peek).not.toHaveBeenCalled()
  })

  it('peek failures are quiet and back off to 2 minutes after 3 in a row', async () => {
    const { a } = watched()
    await openSource(cfg)
    a.peek.mockRejectedValue(new StorageError('network', 'down'))
    for (let i = 1; i <= 3; i++) {
      tick()
      await vi.waitFor(() => expect(a.peek).toHaveBeenCalledTimes(i))
    }
    expect(useLibrary.getState().status).toBe('saved')
    tick(90_000)
    await Promise.resolve()
    expect(a.peek).toHaveBeenCalledTimes(3)
    tick(30_000)
    await vi.waitFor(() => expect(a.peek).toHaveBeenCalledTimes(4))
    a.peek.mockResolvedValue('v1')
    tick(120_000)
    await vi.waitFor(() => expect(a.peek).toHaveBeenCalledTimes(5))
    tick()
    await vi.waitFor(() => expect(a.peek).toHaveBeenCalledTimes(6)) // success → every 30 s again
  })

  it('stops when the session closes', async () => {
    const { a } = watched()
    await openSource(cfg)
    await closeSession()
    tick(120_000)
    window.dispatchEvent(new Event('focus'))
    await Promise.resolve()
    expect(a.peek).not.toHaveBeenCalled()
  })
})
