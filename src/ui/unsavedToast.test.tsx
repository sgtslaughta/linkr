import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { UnsavedToast } from './UnsavedToast'
import { Toaster, useToasts } from './kit/toast'
import { useLibrary, type SaveStatus } from '../store/library'
import { useSources } from '../storage/connect'

const sync = vi.hoisted(() => ({ dirty: false, download: false, needs: false, grant: vi.fn(), save: vi.fn() }))
vi.mock('../storage/sync', () => ({
  hasUnsaved: () => sync.dirty,
  savesOnRequest: () => sync.download,
  needsFileAccess: () => sync.needs,
  grantFileAccess: sync.grant,
}))

const onStatus = vi.fn()
const toasts = () => [...document.querySelectorAll<HTMLElement>('.toast')]
const mount = () => render(<><UnsavedToast onStatus={onStatus} /><Toaster /></>)
const edit = () => act(() => useLibrary.setState((s) => ({ rev: s.rev + 1 })))
const status = (s: SaveStatus, m = '') => act(() => useLibrary.getState().setStatus(s, m))
const dirty = (on = true) => (sync.dirty = on)
const clickAction = (name: string) => act(async () => screen.getByRole('button', { name, hidden: true }).click())

beforeEach(() => {
  vi.useFakeTimers()
  Object.assign(sync, { dirty: false, download: false, needs: false })
  sync.grant.mockReset()
  onStatus.mockReset()
  useToasts.setState({ items: [] })
  useLibrary.setState({ readOnly: false, rev: 0, status: 'saved', statusMessage: '' })
  useSources.setState({ sources: [{ id: 's', name: 'Home' } as never], activeId: 's' })
})
afterEach(() => {
  vi.useRealTimers()
  useSources.setState({ sources: [], activeId: null })
})

test('a normal autosave pending stays quiet until it has been unsaved for 10 s', async () => {
  mount()
  dirty()
  status('unsaved')
  edit()
  act(() => void vi.advanceTimersByTime(9_900))
  expect(toasts()).toHaveLength(0)
  act(() => void vi.advanceTimersByTime(200))
  expect(toasts()).toHaveLength(1)
  expect(toasts()[0]).toHaveTextContent('Unsaved changes')
  await clickAction('Save now')
  expect(sync.grant).toHaveBeenCalledOnce()
})

test('an error shows at once with Retry', async () => {
  mount()
  dirty()
  status('error', 'boom')
  edit()
  expect(toasts()).toHaveLength(1)
  await clickAction('Retry')
  expect(sync.grant).toHaveBeenCalledOnce()
})

test('permission, download and conflict get their own action', async () => {
  mount()
  dirty()
  sync.needs = true
  status('error', "Linkr can't save")
  edit()
  expect(screen.getByRole('button', { name: 'Allow saving', hidden: true })).toBeInTheDocument()
  sync.needs = false
  sync.download = true
  status('unsaved', 'Save to download')
  expect(screen.getByRole('button', { name: 'Download', hidden: true })).toBeInTheDocument()
  sync.download = false
  status('conflict', '1 conflict')
  await clickAction('Resolve')
  expect(onStatus).toHaveBeenCalledWith('conflict')
  expect(toasts()).toHaveLength(0) // an action closes it; the status change re-raises if still unsaved
})

test('saved dismisses it', () => {
  mount()
  dirty()
  status('error', 'boom')
  edit()
  expect(toasts()).toHaveLength(1)
  dirty(false)
  status('saved')
  expect(toasts()).toHaveLength(0)
})

test('dismissed stays away until the next edit, then returns', async () => {
  mount()
  dirty()
  status('error', 'boom')
  edit()
  await act(async () => screen.getByRole('button', { name: 'Dismiss', hidden: true }).click())
  expect(toasts()).toHaveLength(0)
  act(() => void vi.advanceTimersByTime(30_000))
  expect(toasts()).toHaveLength(0)
  edit()
  expect(toasts()).toHaveLength(1)
})

test('never more than one, and never for a read-only library or nothing to save', () => {
  mount()
  dirty()
  status('error', 'a')
  edit()
  status('offline', 'b')
  edit()
  expect(toasts()).toHaveLength(1)
  act(() => useLibrary.setState({ readOnly: true }))
  expect(toasts()).toHaveLength(0)
  act(() => useLibrary.setState({ readOnly: false }))
  dirty(false)
  edit()
  expect(toasts()).toHaveLength(0)
})
