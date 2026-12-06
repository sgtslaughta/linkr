import { act, render, waitFor } from '@testing-library/react'
import { del } from 'idb-keyval'
import { beforeEach, expect, test } from 'vitest'
import { emptyCollection } from '../model/types'
import { useLibrary } from '../store/library'
import { readThemeCache, writeThemeCache } from './cache'
import { setDeviceTheme } from './device'
import { useSlots, useThemeController } from './useTheme'

function Probe() {
  useThemeController()
  return <span data-testid="h">{useSlots().header}</span>
}
const root = () => document.documentElement

beforeEach(async () => {
  localStorage.clear()
  await del('device:theme')
  useLibrary.setState(useLibrary.getInitialState())
})

test('while the library is pending: cached settings apply, the cache is not overwritten', async () => {
  writeThemeCache({ settings: { base: 'index-grid' }, device: null })
  const { getByTestId } = render(<Probe />)
  expect(root().dataset.theme).toBe('index-grid')
  expect(getByTestId('h').textContent).toBe('monumental-count')
  await act(async () => {})
  expect(readThemeCache()?.settings).toEqual({ base: 'index-grid' })
  // the real library arrives: applied and cached
  const c = emptyCollection()
  c.settings.theme = { base: 'construction-grid' }
  act(() => useLibrary.getState().load(c))
  expect(root().dataset.theme).toBe('construction-grid')
  await waitFor(() => expect(readThemeCache()?.settings).toEqual({ base: 'construction-grid' }))
})

test('device override applies as soon as known and on change', async () => {
  act(() => useLibrary.getState().load(emptyCollection()))
  render(<Probe />)
  expect(root().dataset.theme).toBe('catalog-number')
  await act(() => setDeviceTheme({ base: 'terminal-yellow' }))
  await waitFor(() => expect(root().dataset.theme).toBe('terminal-yellow'))
  await waitFor(() => expect(readThemeCache()?.device).toEqual({ base: 'terminal-yellow' }))
})
