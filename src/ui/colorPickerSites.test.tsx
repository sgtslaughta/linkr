import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { del } from 'idb-keyval'
import { SAMPLE } from '../sample'
import { findGroup } from '../model/tree'
import type { Group } from '../model/types'
import { useLibrary } from '../store/library'
import { useUi } from '../store/ui'
import { useSources } from '../storage/connect'
import { SettingsPanel } from './settings/SettingsPanel'
import { GroupForm } from './GroupForm'
import { openPanel, section } from './theme-panel/testkit'
import type { SectionId } from './settings/sections'

/** Every place a color is chosen uses the in-app picker: never the OS one. */
const settings = () => useLibrary.getState().collection.settings
const DEV = 'g_00000002'

beforeEach(async () => {
  localStorage.clear()
  await del('device:theme')
  act(() => {
    useSources.setState({ ready: true, sources: [{ id: 's_x', name: 'Home', kind: 'idb' }], activeId: 's_x', sample: false })
    const c = structuredClone(SAMPLE)
    c.settings.tags = {}
    useLibrary.getState().load(c)
    useUi.setState({ dialog: null })
  })
})

function openSettings(s: SectionId) {
  render(<SettingsPanel />)
  act(() => useUi.getState().openDialog('settings', s))
}

/** Opens the picker named `name` inside `root`, enters `hex` and closes it. */
async function pick(user: ReturnType<typeof userEvent.setup>, root: HTMLElement, name: string, hex: string) {
  await user.click(within(root).getByRole('button', { name }))
  const box = screen.getByRole('textbox', { name: 'Hex' })
  await user.clear(box)
  await user.type(box, `${hex}{Enter}`)
  await user.keyboard('{Escape}')
}

test('Settings ▸ Tags: a pick writes the tag color; No color removes it', async () => {
  const user = userEvent.setup()
  openSettings('tags')
  const list = screen.getByRole('list', { name: 'Tag colors' })
  await pick(user, list, 'reference color picker', '#123456')
  expect(settings().tags.reference?.color).toBe('#123456')
  expect(within(list).getByRole('textbox', { name: 'reference' })).toHaveValue('#123456')
  await user.click(within(list).getByRole('button', { name: 'reference color picker' }))
  await user.click(screen.getByRole('button', { name: 'No color' }))
  expect(settings().tags.reference?.color).toBeUndefined()
})

test('Settings ▸ Types: a pick fills the color field', async () => {
  const user = userEvent.setup()
  openSettings('types')
  const form = screen.getByRole('form', { name: 'Add a type' })
  await pick(user, form, 'Color picker', '#E4002B')
  expect(within(form).getByRole('textbox', { name: /^Color/ })).toHaveValue('#E4002B')
})

test('Group form: Label color has a picker that fills the field and saves', async () => {
  const user = userEvent.setup()
  render(<GroupForm groupId={DEV} onClose={() => {}} />)
  const dlg = screen.getByRole('dialog', { name: 'Edit group: Dev' })
  await pick(user, dlg, 'Label color picker', '#00AA55')
  expect(screen.getByLabelText('Label color')).toHaveValue('#00AA55')
  await user.click(within(dlg).getByRole('button', { name: /^Save/ }))
  expect((findGroup(useLibrary.getState().collection, DEV) as Group).color).toBe('#00AA55')
})

test('Appearance ▸ Colors: a pick writes the token in one undo step', async () => {
  const { user, panel } = await openPanel()
  const sec = await section(user, panel, 'Colors')
  await pick(user, sec, 'Accent color picker', '#1F3FFF')
  const accent = () => settings().theme.light?.accent ?? settings().theme.dark?.accent ?? settings().theme.tokens?.accent
  expect(accent()).toBe('#1F3FFF')
  act(() => useLibrary.getState().undo())
  expect(accent()).toBeUndefined()
})

test('Appearance ▸ Background: a solid color has a picker', async () => {
  act(() => useLibrary.getState().edit((d) => void (d.settings.theme.background = { kind: 'solid', value: '#dfe8f5' })))
  const { user, panel } = await openPanel()
  const sec = await section(user, panel, 'Background')
  await pick(user, sec, 'Background color picker', '#102030')
  expect(settings().theme.background).toMatchObject({ kind: 'solid', value: '#102030' })
})

test('Appearance ▸ Background: Tint has a picker with opacity that writes rgba()', async () => {
  act(() => useLibrary.getState().edit((d) => void (d.settings.theme.background = { kind: 'gradient', value: 'linear-gradient(#000, #fff)' })))
  const { user, panel } = await openPanel()
  const sec = await section(user, panel, 'Background')
  await user.click(within(sec).getByRole('button', { name: 'Tint color picker' }))
  const op = screen.getByRole('slider', { name: 'Opacity' })
  expect(op).toHaveValue('20')
  fireEvent.change(op, { target: { value: '40' } })
  await user.keyboard('{Escape}')
  expect(settings().theme.background).toMatchObject({ kind: 'gradient', tint: 'rgba(0, 0, 0, 0.4)' })
})

test('Group appearance: the accent picker stages the color until Save', async () => {
  const user = userEvent.setup()
  render(<GroupForm groupId={DEV} onClose={() => {}} />)
  const dlg = screen.getByRole('dialog', { name: 'Edit group: Dev' })
  const sec = await section(user, dlg, 'Group appearance')
  await pick(user, sec, 'Accent color picker', '#FF8800')
  await user.click(within(dlg).getByRole('button', { name: /^Save/ }))
  expect((findGroup(useLibrary.getState().collection, DEV) as Group).theme).toMatchObject({ accent: '#FF8800' })
})

test('no OS color input renders in Settings, Appearance or the group form', async () => {
  const user = userEvent.setup()
  openSettings('types')
  expect(document.querySelector('input[type=color]')).toBeNull()
  await user.click(screen.getByRole('tab', { name: 'Tags' }))
  expect(document.querySelector('input[type=color]')).toBeNull()
  await user.click(screen.getByRole('tab', { name: 'Appearance' }))
  for (const d of document.querySelectorAll('details')) d.open = true
  expect(document.querySelector('input[type=color]')).toBeNull()
})

test('no OS color input in the Appearance panel or group form', async () => {
  const { panel } = await openPanel()
  for (const d of panel.querySelectorAll('details')) d.open = true
  expect(panel.querySelector('input[type=color]')).toBeNull()
  render(<GroupForm groupId={DEV} onClose={() => {}} />)
  expect(document.querySelector('input[type=color]')).toBeNull()
})
