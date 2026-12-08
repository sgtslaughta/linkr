import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { SourceDialog } from './SourceDialog'
import { useSources } from '../storage/connect'

const m = vi.hoisted(() => ({ dirty: false, kept: true, activate: vi.fn() }))
vi.mock('../storage/sync', async (orig) => ({
  ...(await orig<typeof import('../storage/sync')>()),
  hasUnsaved: () => m.dirty,
  editsKept: () => m.kept,
}))
vi.mock('../storage/connect', async (orig) => ({ ...(await orig<typeof import('../storage/connect')>()), activate: m.activate }))

beforeEach(() => {
  Object.assign(m, { dirty: false, kept: true })
  m.activate.mockReset().mockResolvedValue(undefined)
  act(() =>
    useSources.setState({
      sources: [{ id: 'a', name: 'Home', kind: 'idb' }, { id: 'b', name: 'Work', kind: 'idb' }] as never,
      activeId: 'a',
    }),
  )
})

const open = async () => {
  const user = userEvent.setup()
  render(<SourceDialog open onClose={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Switch' }))
  return user
}

test('nothing unsaved: switches straight away, saving first', async () => {
  await open()
  await waitFor(() => expect(m.activate).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }), false))
})

test('unsaved edits ask first; Cancel switches nothing', async () => {
  m.dirty = true
  const user = await open()
  expect(screen.getByRole('heading', { name: 'You have unsaved changes in Home' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(m.activate).not.toHaveBeenCalled()
})

test('Save and switch keeps the saving switch; Switch without saving leaves the edits in the device cache', async () => {
  m.dirty = true
  let user = await open()
  await user.click(screen.getByRole('button', { name: 'Save and switch' }))
  await waitFor(() => expect(m.activate).toHaveBeenLastCalledWith(expect.anything(), false))
  cleanup()
  user = await open()
  await user.click(screen.getByRole('button', { name: 'Switch without saving' }))
  await waitFor(() => expect(m.activate).toHaveBeenLastCalledWith(expect.anything(), true))
})

test('edits that would not survive say Discard', async () => {
  m.dirty = true
  m.kept = false
  const user = await open()
  expect(screen.queryByRole('button', { name: 'Switch without saving' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Discard and switch' }))
  await waitFor(() => expect(m.activate).toHaveBeenCalledWith(expect.anything(), true))
})
