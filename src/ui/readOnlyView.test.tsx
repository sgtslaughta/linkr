import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { Shell } from './Shell'
import { useViewPrefs } from '../views/viewPrefs'
import { useToasts } from './kit/toast'
import { SAMPLE_READ_ONLY } from './useExternalDrop'

const radio = (n: string) => within(screen.getByRole('radiogroup', { name: 'Density' })).getByRole('radio', { name: n })
const box = () => screen.getByRole('searchbox', { name: 'Search' })
const msgs = () => useToasts.getState().items.map((t) => t.message)

beforeEach(() => {
  localStorage.clear()
  useViewPrefs.setState({ cache: {} })
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE), true)
    useToasts.setState({ items: [] })
  })
})

test('read-only: density is choosable, kept on this device, never saved, and survives a reload', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  expect(radio('Spacious')).not.toBeOff()
  const before = useLibrary.getState().collection
  await user.click(radio('Spacious'))
  expect(radio('Spacious')).toHaveAttribute('aria-checked', 'true')
  expect(document.documentElement.dataset.density).toBe('spacious')
  expect(useLibrary.getState().collection).toBe(before)
  expect(JSON.parse(localStorage.getItem('linkr:view-prefs:sample')!)).toEqual({ density: 'spacious' })
  cleanup()
  act(() => useViewPrefs.setState({ cache: {} })) // a reload: only localStorage is left
  render(<Shell />)
  expect(radio('Spacious')).toHaveAttribute('aria-checked', 'true')
  expect(document.documentElement.dataset.density).toBe('spacious')
})

test('read-only: Save search explains why, with Get started on the sample', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(box(), 'tag:dev')
  await user.click(screen.getByRole('button', { name: 'Save search' }))
  expect(msgs()).toEqual([SAMPLE_READ_ONLY])
  expect(useToasts.getState().items[0].action?.label).toBe('Get started')
  expect(screen.queryByRole('dialog', { name: 'Save search' })).toBeNull()
})

test('empty query: Save search focuses the search box and says to type first', async () => {
  const user = userEvent.setup()
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
  render(<Shell />)
  await user.click(box())
  await user.click(screen.getByRole('button', { name: 'Save search' }))
  expect(box()).toHaveFocus()
  expect(msgs()).toEqual(['Type a search first'])
})
