import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const scheduleSave = vi.hoisted(() => vi.fn())
vi.mock('./storage/sync', async (orig) => ({ ...(await orig<typeof import('./storage/sync')>()), scheduleSave }))

import App from './App'
import { useSources } from './storage/connect'
import { useLibrary } from './store/library'

beforeEach(() => {
  window.history.replaceState(null, '', '/?demo=1')
  scheduleSave.mockClear()
})
afterEach(() => window.history.replaceState(null, '', '/'))

const edit = () => act(() => useLibrary.getState().edit((d) => void (d.settings.openTabsConfirmAbove = d.settings.openTabsConfirmAbove + 1)))

test('?demo=1: editable sample, Sample banner, no Welcome, never saved; saves once a real source connects', async () => {
  render(<App />)
  const nav = screen.getByRole('navigation', { name: 'Library' })
  expect(await within(nav).findByRole('treeitem', { name: /^Dev\b/ })).toBeInTheDocument()
  expect(screen.getByRole('note')).toHaveTextContent('Sample library')
  expect(screen.queryByRole('dialog')).toBeNull()
  edit()
  expect(scheduleSave).not.toHaveBeenCalled()
  act(() => useSources.setState({ activeId: 'src_1' }))
  edit()
  expect(scheduleSave).toHaveBeenCalledTimes(1)
})
