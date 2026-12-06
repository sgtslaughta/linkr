import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { UnsavedToast } from './UnsavedToast'
import { Toaster, toast, useToasts } from './kit/toast'
import { useLibrary, type SaveStatus } from '../store/library'
import { useSources } from '../storage/connect'
import { useModalStack } from './kit/modalStack'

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
  expect(toasts()).toHaveLength(0) // an action closes it while it works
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

test('Resolve: the toast comes back when its dialog closes without fixing anything', async () => {
  mount()
  dirty()
  status('conflict', '1 conflict')
  edit()
  await clickAction('Resolve')
  expect(toasts()).toHaveLength(0)
  const dlg = document.createElement('dialog')
  act(() => useModalStack.setState({ stack: [dlg] }))
  expect(toasts()).toHaveLength(0)
  act(() => useModalStack.setState({ stack: [] }))
  expect(toasts()).toHaveLength(1)
})

test('Retry that fails again brings it back; so does a refused permission prompt after a moment', async () => {
  mount()
  dirty()
  status('error', 'boom')
  edit()
  await clickAction('Retry')
  expect(toasts()).toHaveLength(0)
  status('saving')
  status('error', 'boom') // same message as before
  expect(toasts()).toHaveLength(1)
  await clickAction('Retry')
  expect(toasts()).toHaveLength(0)
  act(() => void vi.advanceTimersByTime(3_100)) // nothing changed
  expect(toasts()).toHaveLength(1)
})

test('it is a warning toast, and the 3-toast cap never evicts it for a passing one', () => {
  mount()
  dirty()
  status('error', 'boom')
  edit()
  expect(toasts()[0].dataset.kind).toBe('warn')
  act(() => {
    toast.error('a')
    toast.error('b')
    toast.error('c')
  })
  expect(toasts().some((t) => t.dataset.kind === 'warn')).toBe(true)
})

test('a Retry that is still saving does not flash a label-less "Still saving" toast', async () => {
  mount()
  dirty()
  status('unsaved')
  edit()
  act(() => void vi.advanceTimersByTime(10_100)) // late
  status('error', 'boom')
  await clickAction('Retry')
  status('saving')
  expect(toasts()).toHaveLength(0)
  act(() => void vi.advanceTimersByTime(10_100))
  expect(toasts()[0]).toHaveTextContent('Still saving')
})

test('the hold timer is cleared: a status change frees it, a second click restarts it, unmount drops it', async () => {
  const clear = vi.spyOn(globalThis, 'clearTimeout')
  const { unmount } = mount()
  dirty()
  status('error', 'boom')
  edit()
  await clickAction('Retry')
  status('saving') // frees: the pending hold timer is cleared
  expect(clear).toHaveBeenCalled()
  status('error', 'boom2')
  await clickAction('Retry')
  act(() => void vi.advanceTimersByTime(2_000))
  status('error', 'boom3') // a new status; toast back
  await clickAction('Retry')
  act(() => void vi.advanceTimersByTime(2_000)) // the first click's timer would fire here, if it were still armed
  expect(toasts()).toHaveLength(0)
  act(() => void vi.advanceTimersByTime(1_100))
  expect(toasts()).toHaveLength(1)
  clear.mockClear()
  await clickAction('Retry')
  unmount()
  expect(clear).toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
})
