import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findLink } from '../../model/tree'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useToasts } from '../kit/toast'
import { Shell } from '../Shell'
import { SAMPLE_READ_ONLY } from '../useExternalDrop'
import { selection } from './store'

const DEV = 'g_00000002'
const GH = 'l_00000001' // dev/rust
const RS = 'l_00000002' // dev/rust, reference
const lib = () => useLibrary.getState()
const tags = (id: string) => findLink(lib().collection, id)!.link.tags ?? []
const bar = () => screen.getByRole('toolbar', { name: 'Bulk actions' })
const status = () => screen.getByRole('status', { name: 'Notifications' })
const dlg = () => screen.getByRole('dialog', { name: 'Tags for 2 links' })
const box = (name: string) => within(dlg()).getByRole('checkbox', { name })
const apply = () => within(dlg()).getByRole('button', { name: 'Apply' })

async function open(readOnly = false) {
  act(() => {
    lib().load(structuredClone(SAMPLE), readOnly)
    lib().select({ groupId: DEV, linkId: null })
  })
  render(<Shell />)
  act(() => selection.addAll([GH, RS]))
  const user = userEvent.setup()
  await user.click(within(bar()).getByRole('button', { name: 'Tags…' }))
  return user
}

afterEach(() => vi.restoreAllMocks())
beforeEach(() => {
  act(() => selection.clear())
  useToasts.setState({ items: [] })
})

test('every library tag, tri-state from the selection; filterable', async () => {
  const user = await open()
  expect(within(dlg()).getAllByRole('checkbox').map((b) => b.textContent)).toEqual(['dev/frontend', 'dev/rust', 'reference', 'work'])
  expect(box('dev/rust')).toHaveAttribute('aria-checked', 'true')
  expect(box('reference')).toHaveAttribute('aria-checked', 'mixed')
  expect(box('work')).toHaveAttribute('aria-checked', 'false')
  expect(apply()).toBeOff()
  await user.type(within(dlg()).getByRole('searchbox', { name: 'Find or create tags' }), 'rust')
  expect(within(dlg()).getAllByRole('checkbox').map((b) => b.textContent)).toEqual(['dev/rust'])
})

test('add and remove in one apply: one edit, one undo step, one toast', async () => {
  const user = await open()
  await user.click(box('work'))
  await user.click(box('dev/rust'))
  expect(dlg()).toHaveTextContent('Add 1 · Remove 1 across 2 links')
  await user.click(apply())
  expect(tags(GH)).toEqual(['work'])
  expect(tags(RS)).toEqual(['reference', 'work'])
  expect(status()).toHaveTextContent('Updated tags on 2 links')
  act(() => lib().undo())
  expect(tags(GH)).toEqual(['dev/rust'])
  expect(tags(RS)).toEqual(['dev/rust', 'reference'])
})

test('a mixed tag cycles all → none → as is', async () => {
  const user = await open()
  await user.click(box('reference'))
  expect(box('reference')).toHaveAttribute('aria-checked', 'true')
  await user.click(box('reference'))
  expect(box('reference')).toHaveAttribute('aria-checked', 'false')
  await user.click(box('reference'))
  expect(box('reference')).toHaveAttribute('aria-checked', 'mixed')
  expect(apply()).toBeOff()
})

test('typing new names offers to create them, split on commas like the link form', async () => {
  const user = await open()
  await user.type(within(dlg()).getByRole('searchbox', { name: 'Find or create tags' }), ' later, soon,later')
  await user.click(within(dlg()).getByRole('button', { name: 'Create tags later, soon' }))
  expect(box('later')).toHaveAttribute('aria-checked', 'true')
  expect(box('soon')).toHaveAttribute('aria-checked', 'true')
  await user.click(apply())
  expect(tags(GH)).toEqual(['dev/rust', 'later', 'soon'])
})

test('keyboard: arrows move, Space toggles, Enter applies', async () => {
  const user = await open()
  box('dev/frontend').focus()
  await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
  expect(box('work')).toHaveFocus()
  await user.keyboard(' ')
  expect(box('work')).toHaveAttribute('aria-checked', 'true')
  await user.keyboard('{Enter}')
  expect(tags(GH)).toEqual(['dev/rust', 'work'])
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('read-only: Tags… says why and opens nothing', async () => {
  await open(true)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(status()).toHaveTextContent(SAMPLE_READ_ONLY)
})

test('Copy URLs lives in More…, one URL per line', async () => {
  act(() => {
    lib().load(structuredClone(SAMPLE))
    lib().select({ groupId: DEV, linkId: null })
  })
  render(<Shell />)
  act(() => selection.addAll([GH, RS]))
  const user = userEvent.setup()
  const write = vi.spyOn(navigator.clipboard, 'writeText')
  expect(within(bar()).queryByRole('button', { name: 'Copy URLs' })).toBeNull()
  const more = within(bar()).getByRole('button', { name: 'More…' })
  expect(more).toHaveAttribute('aria-haspopup', 'menu')
  await user.click(more)
  expect(more).toHaveAttribute('aria-expanded', 'true')
  await user.click(screen.getByRole('menuitem', { name: 'Copy URLs' }))
  expect(write).toHaveBeenCalledWith('https://github.com/\nhttps://doc.rust-lang.org/std/')
})

test('T11: the summary formats counts of 1,000 and more', async () => {
  const user = await open()
  const find = within(dlg()).getByRole('searchbox', { name: 'Find or create tags' })
  fireEvent.change(find, { target: { value: Array.from({ length: 1200 }, (_, i) => `t${i}`).join(',') } })
  find.focus()
  await user.keyboard('{Enter}')
  expect(dlg()).toHaveTextContent('Add 1,200 across 2 links')
})
