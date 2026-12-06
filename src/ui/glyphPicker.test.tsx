import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { findGroup, findLink } from '../model/tree'
import { loadGlyphBrands } from '../icons/glyphs'
import { LinkForm } from './LinkForm'
import { GroupForm } from './GroupForm'

const LINK = 'l_00000001'
const GROUP = SAMPLE.groups[0].id

beforeAll(loadGlyphBrands)
beforeEach(() => act(() => useLibrary.getState().load(structuredClone(SAMPLE))))

const icon = () => findLink(useLibrary.getState().collection, LINK)!.link.icon

async function openPicker(ui = <LinkForm linkId={LINK} onClose={() => {}} />) {
  const user = userEvent.setup()
  render(ui)
  await user.click(screen.getByRole('button', { name: /^Icon\b/ }))
  return user
}
const picker = () => screen.getByRole('dialog', { name: 'Choose icon' })

test('type to filter, arrows + Enter choose, saved as one edit', async () => {
  const user = await openPicker()
  const box = within(picker()).getByRole('combobox', { name: 'Search icons' })
  expect(box).toHaveFocus()
  await user.type(box, 'github')
  const first = within(picker()).getAllByRole('option')[1]
  expect(first).toHaveAccessibleName(/simple:github/)
  // the top match is active as soon as you type: Enter picks it
  expect(box).toHaveAttribute('aria-activedescendant', first.id)
  expect(within(picker()).getByText('GitHub (simple:github)')).toHaveAttribute('aria-live', 'polite')
  await user.keyboard('{Enter}')
  expect(screen.queryByRole('dialog', { name: 'Choose icon' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: /^Icon\b/ })).toHaveAccessibleName('Icon simple:github')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(icon()).toBe('simple:github')
})

test('shows the current glyph selected; None clears it; Esc closes only the picker', async () => {
  act(() => useLibrary.getState().edit((d) => void (findLink(d, LINK)!.link.icon = 'lucide:star')))
  const user = await openPicker()
  const cur = within(picker()).getByRole('option', { name: /lucide:star/ })
  expect(cur).toHaveAttribute('aria-selected', 'true')
  expect(cur).toHaveAccessibleName('lucide:star (current)')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Choose icon' })).not.toBeInTheDocument()
  expect(screen.getByRole('dialog', { name: 'Edit link' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /^Icon\b/ }))
  await user.click(within(picker()).getByRole('option', { name: 'None (automatic)' }))
  expect(screen.getByRole('button', { name: /^Icon\b/ })).toHaveAccessibleName('Icon Automatic')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(icon()).toBeUndefined()
})

test('remote URLs are never offered (airgapped); no remote fetch from the field preview', async () => {
  act(() => useLibrary.getState().edit((d) => void (findLink(d, LINK)!.link.icon = undefined)))
  const user = await openPicker()
  expect(document.querySelector('.gp-field img')).toBeNull()
  await user.type(within(picker()).getByRole('combobox'), 'https://example.com/i.png')
  expect(within(picker()).queryByRole('option', { name: /^Use / })).toBeNull()
  expect(document.querySelector('.gp img')).toBeNull()
})

test('a typed emoji can be used as is', async () => {
  const user = await openPicker()
  await user.type(within(picker()).getByRole('combobox'), '🎮')
  await user.click(within(picker()).getByRole('option', { name: 'Use 🎮' }))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(icon()).toBe('🎮')
})

test('group form uses the picker too', async () => {
  const user = await openPicker(<GroupForm groupId={GROUP} onClose={() => {}} />)
  await user.type(within(picker()).getByRole('combobox'), 'folder-open')
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(findGroup(useLibrary.getState().collection, GROUP)!.icon).toBe('lucide:folder-open')
})

test('type then Enter picks the top match, not None', async () => {
  const user = await openPicker()
  await user.type(within(picker()).getByRole('combobox'), 'github')
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(icon()).toBe('simple:github')
})

test('with a free-text query the Use row is active', async () => {
  const user = await openPicker()
  await user.type(within(picker()).getByRole('combobox'), '🎮')
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(icon()).toBe('🎮')
})
