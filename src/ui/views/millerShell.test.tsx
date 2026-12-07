import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useViewPrefs } from '../../views/viewPrefs'
import { Shell } from '../Shell'

const DEV = 'g_00000002'

function open(groupId: string | null = null, view = 'miller') {
  const c = structuredClone(SAMPLE)
  c.settings.view = view as 'miller'
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId, linkId: null })
  })
  render(<Shell />)
  return userEvent.setup()
}

beforeEach(() => {
  localStorage.clear()
  useViewPrefs.setState({ cache: {} })
  Element.prototype.scrollIntoView = vi.fn()
})

test('Columns routes to the miller view, at the library root with no group', () => {
  open()
  expect(screen.getByRole('listbox', { name: 'Library' })).toBeInTheDocument()
  expect(screen.getAllByRole('listbox')).toHaveLength(1)
})

test('the path follows selection.groupId; choosing a group updates it', async () => {
  const user = open(DEV)
  expect(screen.getByRole('listbox', { name: 'Dev' })).toBeInTheDocument()
  await user.click(within(screen.getByRole('listbox', { name: 'Dev' })).getByRole('option', { name: 'Rust' }))
  expect(useLibrary.getState().selection.groupId).toBe('g_00000003')
  expect(screen.getByRole('listbox', { name: 'Rust' })).toBeInTheDocument()
})

test('clicking a link selects it for the detail panel', async () => {
  const user = open('g_00000003')
  await user.click(within(screen.getByRole('listbox', { name: 'Rust' })).getByRole('option', { name: 'docs.rs' }))
  expect(useLibrary.getState().selection.linkId).toBe('l_0000000v')
})

test('search falls back to cards', async () => {
  const user = open(DEV)
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'rust')
  expect(screen.getByRole('main')).toHaveAttribute('data-view', 'cards')
})
