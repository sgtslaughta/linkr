import { act, screen, waitFor, within } from '@testing-library/react'
import { del } from 'idb-keyval'
import { beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { getDeviceTheme } from '../../theme/device'
import { openPanel, section } from './testkit'

const theme = () => useLibrary.getState().collection.settings.theme
const html = () => document.documentElement

beforeEach(async () => {
  localStorage.clear()
  await del('device:theme')
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
})

test('theme cards and mode switch apply live', async () => {
  const { user, panel } = await openPanel()
  await user.click(within(panel).getByRole('radio', { name: /Index Grid/ }))
  expect(theme().base).toBe('index-grid')
  await waitFor(() => expect(html().dataset.theme).toBe('index-grid'))
  await user.click(within(panel).getByRole('radio', { name: 'Dark' }))
  await waitFor(() => expect(html().dataset.mode).toBe('dark'))
})

test('opens with focus on the All devices radio, not a section summary', async () => {
  await openPanel()
  expect(screen.getByRole('radio', { name: 'All devices' })).toHaveFocus()
})

test('only Theme & mode is open by default', async () => {
  const { panel } = await openPanel()
  const open = [...panel.querySelectorAll('details')].filter((d) => d.open).map((d) => d.querySelector('summary')?.textContent)
  expect(open).toEqual(['Theme & mode'])
})

test('contrast hint shows while text fails AA and clears when it passes', async () => {
  const { user, panel } = await openPanel()
  await user.click(within(panel).getByRole('radio', { name: 'Dark' }))
  const colors = await section(user, panel, 'Colors')
  const fg = within(colors).getByRole('textbox', { name: 'Text' })
  await user.clear(fg)
  await user.type(fg, '#333333{Enter}')
  expect(theme().dark?.fg).toBe('#333333')
  expect(await within(colors).findByText(/needs 4\.5:1/)).toBeVisible()
  expect(within(colors).getByText(/needs 4\.5:1/).closest('[aria-live]')).toHaveAttribute('aria-live', 'polite')
  await user.clear(fg)
  await user.type(fg, '#FFFFFF{Enter}')
  await waitFor(() => expect(within(colors).queryByText(/needs 4\.5:1/)).toBeNull())
})

test('This device only: theme goes to the device override, not the library', async () => {
  const { user, panel } = await openPanel()
  await user.click(within(panel).getByRole('radio', { name: 'This device only' }))
  await user.click(within(panel).getByRole('radio', { name: /Terminal Yellow/ }))
  expect(theme().base).toBeUndefined()
  await waitFor(async () => expect(await getDeviceTheme()).toEqual({ base: 'terminal-yellow' }))
  await waitFor(() => expect(html().dataset.theme).toBe('terminal-yellow'))
  await user.click(await within(panel).findByRole('button', { name: 'Reset this device' }))
  await waitFor(async () => expect(await getDeviceTheme()).toBeNull())
})

test('Reset removes the key for the current mode', async () => {
  const { user, panel } = await openPanel()
  await user.click(within(panel).getByRole('radio', { name: 'Light' }))
  const colors = await section(user, panel, 'Colors')
  const accent = within(colors).getByRole('textbox', { name: 'Accent' })
  await user.clear(accent)
  await user.type(accent, '#123456{Enter}')
  expect(theme().light?.accent).toBe('#123456')
  await user.click(within(colors).getByRole('button', { name: 'Reset Accent to theme default' }))
  expect(theme().light?.accent).toBeUndefined()
})

test('Ctrl+Z in the panel undoes the last theme change', async () => {
  const { user, panel } = await openPanel()
  await user.click(within(panel).getByRole('radio', { name: /Index Grid/ }))
  expect(theme().base).toBe('index-grid')
  await user.keyboard('{Control>}z{/Control}')
  expect(theme().base).toBeUndefined()
})

test('custom CSS: unbalanced braces are listed and Apply is disabled', async () => {
  const { user, panel } = await openPanel()
  const css = await section(user, panel, 'Custom CSS')
  await user.click(within(css).getByRole('textbox', { name: 'Custom CSS' }))
  await user.paste('} x {')
  expect(within(css).getByText('Unbalanced braces')).toBeInTheDocument()
  expect(within(css).getByRole('button', { name: 'Apply custom CSS' })).toBeOff()
})

test('Esc closes the panel and returns focus to the Appearance button', async () => {
  const { user } = await openPanel()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Appearance' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Appearance' })).toHaveFocus()
})
