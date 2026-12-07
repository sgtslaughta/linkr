import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test } from 'vitest'
import { findGroup } from '../model/tree'
import type { Group } from '../model/types'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { Shell } from './Shell'
import { groupMenu } from './groupMenuTest'
import { hoverTip } from './tooltip/testkit'

const DEV = 'g_00000002'
const dev = () => findGroup(useLibrary.getState().collection, DEV) as Group
const nav = () => screen.getByRole('navigation', { name: 'Library' })
const shell = () => document.querySelector('.shell') as HTMLElement

beforeEach(() => {
  const c = structuredClone(SAMPLE)
  c.settings.theme = { base: 'index-grid', mode: 'dark' }
  ;(findGroup(c, DEV) as Group).theme = { accent: '#00FF00', background: { kind: 'solid', value: '#102030' } }
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
})

test('the selected group accent goes on .shell; another group removes it', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  expect(shell().style.getPropertyValue('--accent')).toBe('#00FF00')
  expect(shell().style.getPropertyValue('--sel')).toBe('') // IG selection is a tint (P2-012); the active nav block reads --accent
  expect(document.documentElement.style.getPropertyValue('--bg-layer')).toBe('#102030')
  await user.click(within(nav()).getByRole('treeitem', { name: /^Rust\b/ }))
  expect(shell().style.getPropertyValue('--accent')).toBe('#00FF00') // inherited from Dev
  await user.click(within(nav()).getByRole('treeitem', { name: /^Games\b/ }))
  expect(shell().style.getPropertyValue('--accent')).toBe('')
  expect(document.documentElement.style.getPropertyValue('--bg-layer')).toBe('')
})

test('GroupAppearance: edits preview without touching the library; Reset clears the draft; Esc closes', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  const before = structuredClone(dev().theme)
  await groupMenu(user, 'Dev', /Edit group/)
  const form = screen.getByRole('dialog', { name: /^Edit group/ })
  await user.click(within(form).getByText('Group appearance', { selector: 'summary' }))
  expect(within(form).getByText(/^Saved in your library file/)).toBeInTheDocument()
  const accent = within(form).getByRole('textbox', { name: 'Accent' })
  expect(await hoverTip(user, accent)).toBeTruthy()
  await user.clear(accent)
  await user.type(accent, '#00A86B{Enter}')
  expect(shell().style.getPropertyValue('--accent')).toBe('#00A86B')
  expect(dev().theme).toEqual(before) // only Save writes
  expect(screen.getByRole('dialog', { name: /^Edit group/ })).toBeInTheDocument() // Enter commits the field, does not submit
  await user.selectOptions(within(form).getByRole('combobox', { name: 'Card style' }), 'tile')
  await user.click(within(form).getByRole('button', { name: 'Reset group appearance' }))
  expect(shell().style.getPropertyValue('--accent')).toBe('')
  expect(within(form).getByRole('button', { name: 'Reset group appearance' })).toHaveAttribute('aria-disabled', 'true')
  // no local-image option in a group override
  expect(within(form).queryByRole('option', { name: 'Image from this device' })).toBeNull()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: /^Edit group/ })).toBeNull()
  expect(dev().theme).toEqual(before)
  expect(shell().style.getPropertyValue('--accent')).toBe('#00FF00') // preview gone with the form
})

test('a field Reset that disables itself keeps Esc closing the form', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  await groupMenu(user, 'Dev', /Edit group/)
  const form = screen.getByRole('dialog', { name: /^Edit group/ })
  await user.click(within(form).getByText('Group appearance', { selector: 'summary' }))
  await user.click(within(form).getByRole('button', { name: 'Reset Accent to theme default' }))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: /^Edit group/ })).toBeNull()
})

test('ColorField warns when the accent is under 3:1 on the background', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  await groupMenu(user, 'Dev', /Edit group/)
  const form = screen.getByRole('dialog', { name: /^Edit group/ })
  await user.click(within(form).getByText('Group appearance', { selector: 'summary' }))
  const accent = within(form).getByRole('textbox', { name: 'Accent' })
  await user.clear(accent)
  await user.type(accent, '#111111{Enter}')
  expect(within(form).getByText(/^Hard to read on Background: .*\(needs 3:1\)$/)).toBeInTheDocument()
})
