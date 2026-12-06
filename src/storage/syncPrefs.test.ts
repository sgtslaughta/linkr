import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clear, set } from 'idb-keyval'
import { useLibrary } from '../store/library'
import { boot, useSources } from './connect'
import { setSourceSync } from './setup'
import { listSources, saveSource, setActive } from './sources'
import { closeSession, openSource, saveNow, scheduleSave } from './sync'
import { MANUAL_SAVE, pollOf } from './syncPrefs'
import { base, closeTab, editTitle, mockAdapter, yaml } from './testkit'
import type { SourceConfig, StorageAdapter } from './types'
import { watchRemote } from './watch'

const fake = vi.hoisted(() => ({ adapter: null as unknown as StorageAdapter }))
vi.mock('./registry', () => ({ createAdapter: () => fake.adapter }))
vi.mock('./watch', async (orig) => ({ ...(await orig<typeof import('./watch')>()), watchRemote: vi.fn() }))
const watchMock = vi.mocked(watchRemote)

function adapter() {
  const a = Object.assign(mockAdapter(fake), { peek: vi.fn(async () => 'v1') })
  a.load.mockResolvedValue({ text: yaml(base), version: 'v1' })
  a.save.mockResolvedValue({ version: 'v2' })
  return a
}
const cfg = (sync?: SourceConfig['sync']): SourceConfig => ({ id: 'w1', name: 'Team', kind: 's3', endpoint: 'https://s3.test', bucket: 'b', key: 'k', region: 'r', pathStyle: true, sync })
const lastWatch = () => watchMock.mock.calls.at(-1)!

beforeEach(async () => {
  await clear()
  closeTab()
  watchMock.mockClear()
  useSources.setState({ ready: false, sources: [], activeId: null, sample: false })
})
afterEach(() => closeSession())

describe('per-source sync settings', () => {
  it('defaults: absent settings poll every 30 s', () => {
    expect(pollOf(cfg())).toBe(30_000)
    expect(pollOf(cfg({ watch: 300 }))).toBe(300_000)
  })
  it('the watcher runs at the source’s interval, or not at all when off', async () => {
    adapter()
    await openSource(cfg({ watch: 60 }))
    expect(lastWatch()[0]).not.toBeNull()
    expect(lastWatch()[1]).toBe(60_000)
    await openSource(cfg({ watch: 0 }))
    expect(lastWatch()[0]).toBeNull()
  })
  it('autosave off: edits wait for Ctrl+S, which saves', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const a = adapter()
      await openSource(cfg({ autosave: false }))
      editTitle(0, 'edited')
      scheduleSave() // what App does on every edit
      await vi.advanceTimersByTimeAsync(5000)
      expect(a.save).not.toHaveBeenCalled()
      expect(useLibrary.getState().statusMessage).toBe(MANUAL_SAVE)
      await saveNow()
      expect(a.save).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
  it('settings persist in the source list, are validated on load, and apply to the active source', async () => {
    adapter()
    await saveSource(cfg())
    await setActive('w1')
    await boot()
    await setSourceSync(cfg(), { autosave: false, watch: 300 })
    expect((await listSources())[0].sync).toEqual({ autosave: false, watch: 300 })
    expect(lastWatch()[1]).toBe(300_000)
    await set('sources', [{ ...cfg(), sync: { autosave: 'yes', watch: 7 } }])
    expect((await listSources())[0].sync).toBeUndefined()
  })
})
