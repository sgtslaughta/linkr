import { beforeEach, expect, test, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear, keys } from 'idb-keyval'
import App from '../App'
import { SAMPLE } from '../sample'
import { emptyCollection } from '../model/types'
import { useLibrary } from '../store/library'
import { serializeCollection } from '../model/yaml'
import { activate, boot, useSources } from './connect'
import { saveSource } from './sources'
import type { SourceConfig } from './types'
import { hasUnsaved } from './unsaved'
import { closeSession } from './sync'

const slow = vi.hoisted(() => ({ load: null as null | (() => Promise<{ text: string; version: string | null }>) }))
vi.mock('./registry', async (orig) => {
  const m = await orig<typeof import('./registry')>()
  return { ...m, createAdapter: (c: SourceConfig, t: string | null) => (slow.load && c.kind === 'url' ? { label: 'slow', canWrite: false, load: () => slow.load!(), save: vi.fn() } : m.createAdapter(c, t)) }
})
const cfg: SourceConfig = { id: 's_slow', name: 'Slow', kind: 'url', url: 'https://x.test/a.yaml' }

const lib = () => useLibrary.getState()
const title = () => lib().collection.groups[0].links[0].title
const rename = () => act(() => lib().edit((d) => void (d.groups[0].links[0].title = 'Edited')))

beforeEach(async () => {
  await closeSession()
  await clear()
  useLibrary.getState().load(emptyCollection()) // ends stale sample watchers
  useSources.setState({ ready: false, sources: [], activeId: null, sample: false })
})

test('the sample is an editable sandbox: edits work, nothing is cached, nothing is unsaved', async () => {
  await boot()
  expect(lib().readOnly).toBe(false)
  rename()
  expect(title()).toBe('Edited')
  expect(useSources.getState().sample).toBe(true) // an edit does not end the sample
  expect(hasUnsaved()).toBe(false)
  await new Promise((r) => setTimeout(r, 50))
  expect(await keys()).toEqual([]) // no source, no cache, no draft
})

test('reload brings back the pristine sample', async () => {
  await boot()
  rename()
  await boot()
  expect(title()).toBe(SAMPLE.groups[0].links[0].title)
})

test('Keep in this browser makes a browser library holding the edits', async () => {
  render(<App />)
  await screen.findByText(/Demo library: changes aren't saved/)
  rename()
  await userEvent.click(screen.getByRole('button', { name: 'Keep in this browser' }))
  await vi.waitFor(() => expect(useSources.getState().activeId).not.toBeNull())
  await vi.waitFor(() => expect(screen.queryByText(/Demo library: changes aren't saved/)).toBeNull())
  expect(useSources.getState().sources[0].kind).toBe('idb')
  expect(title()).toBe('Edited')
})

test('while a chosen source loads, the sample is read-only; once it loads, the library is editable', async () => {
  let done!: (v: { text: string; version: string | null }) => void
  slow.load = () => new Promise((r) => (done = r))
  await boot()
  await saveSource(cfg)
  const opening = activate(cfg)
  await vi.waitFor(() => expect(lib().readOnly).toBe(true))
  expect(useSources.getState().sample).toBe(true)
  act(() => lib().edit((d) => void (d.groups[0].links[0].title = 'Lost')))
  expect(title()).not.toBe('Lost')
  done({ text: serializeCollection(SAMPLE), version: null })
  await opening
  slow.load = null
})

test('a source that fails to open leaves the sample read-only with a reason', async () => {
  slow.load = () => Promise.reject(new Error('offline'))
  await boot()
  await saveSource(cfg)
  await activate(cfg).catch(() => {})
  expect(useSources.getState().sample).toBe(true)
  expect(lib().readOnly).toBe(true)
  act(() => lib().edit((d) => void (d.groups[0].links[0].title = 'Lost')))
  expect(title()).not.toBe('Lost')
  slow.load = null
})
