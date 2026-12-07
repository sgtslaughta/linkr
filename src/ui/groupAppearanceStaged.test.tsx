import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addGroup, findGroup } from '../model/tree'
import type { Group } from '../model/types'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { Shell } from './Shell'
import { groupMenu } from './groupMenuTest'

// R7: group appearance is staged. Preview without the store; Save writes it in its one edit; anything else writes nothing.
const DEV = 'g_00000002'
const dev = () => findGroup(useLibrary.getState().collection, DEV) as Group
const shell = () => document.querySelector('.shell') as HTMLElement
const nav = () => screen.getByRole('navigation', { name: 'Library' })
const BEFORE = { accent: '#00FF00', background: { kind: 'solid', value: '#102030' } }

const fresh = () => {
  const c = structuredClone(SAMPLE)
  ;(findGroup(c, DEV) as Group).theme = structuredClone(BEFORE)
  return c
}
beforeEach(() => act(() => useLibrary.getState().load(fresh())))

async function preview(user: ReturnType<typeof userEvent.setup>) {
  await groupMenu(user, 'Dev', /Edit group/)
  const form = screen.getByRole('dialog', { name: 'Edit group: Dev' })
  await user.click(within(form).getByText('Group appearance', { selector: 'summary' }))
  const accent = within(form).getByRole('textbox', { name: 'Accent' })
  await user.clear(accent)
  await user.type(accent, '#00A86B{Enter}')
  await user.selectOptions(within(form).getByRole('combobox', { name: 'Card style' }), 'tile')
  expect(shell().style.getPropertyValue('--accent')).toBe('#00A86B') // previewed live
  return form
}

async function setup() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  return user
}

test('the preview never edits the library: no rev bump, so no autosave is scheduled', async () => {
  const user = await setup()
  const schedule = vi.fn()
  const off = useLibrary.subscribe((s, p) => s.rev !== p.rev && schedule()) // what App wires to scheduleSave
  await user.click(within(await preview(user)).getByRole('button', { name: 'Cancel' }))
  off()
  expect(schedule).not.toHaveBeenCalled()
  expect(dev().theme).toEqual(BEFORE)
  expect(useLibrary.getState().canUndo).toBe(false)
  expect(shell().style.getPropertyValue('--accent')).toBe('#00FF00')
})

test('Cancel after 200 earlier edits (a full undo history) leaves the group as it was', async () => {
  for (let i = 0; i < 200; i++) act(() => useLibrary.getState().edit((d) => void addGroup(d, null, `G${i}`)))
  const user = await setup()
  await user.click(within(await preview(user)).getByRole('button', { name: 'Cancel' }))
  expect(dev().theme).toEqual(BEFORE)
})

test('Cancel after the library reloads mid-preview leaves the group as it was', async () => {
  const user = await setup()
  const form = await preview(user)
  act(() => useLibrary.getState().load(fresh())) // a watcher refresh or conflict retry
  await user.click(within(form).getByRole('button', { name: 'Cancel' }))
  expect(dev().theme).toEqual(BEFORE)
})

test('an unrelated edit during the preview survives Cancel, and is not merged into Save', async () => {
  const user = await setup()
  let form = await preview(user)
  act(() => useLibrary.getState().edit((d) => void addGroup(d, null, 'Elsewhere')))
  await user.click(within(form).getByRole('button', { name: 'Cancel' }))
  const names = () => useLibrary.getState().collection.groups.map((g) => g.name)
  expect(names()).toContain('Elsewhere')
  form = await preview(user)
  act(() => useLibrary.getState().edit((d) => void addGroup(d, null, 'Also')))
  await user.click(within(form).getByRole('button', { name: 'Save' }))
  expect(dev().theme).toMatchObject({ accent: '#00A86B', layout: { cardStyle: 'tile' } })
  act(() => useLibrary.getState().undo()) // Save is one step
  expect(dev().theme).toEqual(BEFORE)
  expect(names()).toContain('Also')
})
