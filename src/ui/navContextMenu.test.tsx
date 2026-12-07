import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findGroup } from '../model/tree'
import type { Collection } from '../model/types'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { Shell } from './Shell'
import { queryUrls } from './navMenu'
import { useToasts } from './kit/toast'

let open: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  localStorage.clear()
  open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
})
afterEach(() => vi.restoreAllMocks())

function shell(edit: (c: Collection) => void = () => {}, readOnly = false) {
  const c = structuredClone(SAMPLE)
  edit(c)
  act(() => {
    useLibrary.getState().load(c, readOnly)
    useLibrary.getState().select({ groupId: c.groups[0].id, linkId: null })
    useToasts.setState({ items: [] })
  })
  render(<Shell />)
  return userEvent.setup()
}

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const item = (name: string) => within(nav()).getByRole('treeitem', { name: new RegExp(`^${name}, `) })
const menu = () => screen.getByRole('menu')
const labels = () => within(menu()).getAllByRole('menuitem').map((i) => i.firstChild!.textContent)
const groupId = () => useLibrary.getState().selection.groupId
const rightClick = (user: ReturnType<typeof shell>, el: Element) => user.pointer({ keys: '[MouseRight]', target: el })

test('right click on a group: its menu, with shortcut hints; the menu sits outside the tree', async () => {
  const user = shell()
  const before = groupId()
  await rightClick(user, item('Dev'))
  expect(menu()).toHaveAccessibleName('Dev')
  expect(labels()).toEqual(['Open all in tabs', 'Collapse', 'Add link here', 'New subgroup…', 'Edit group…', 'Move group…', 'Move group to Trash'])
  expect(within(menu()).getByRole('menuitem', { name: /Edit group/ })).toHaveTextContent('E')
  expect(nav().contains(menu())).toBe(false)
  expect(groupId()).toBe(before) // a right click doesn't navigate
})

test.each(['{Shift>}{F10}{/Shift}', '{ContextMenu}'])('%s on a focused group opens its menu; Esc puts focus back', async (keys) => {
  const user = shell()
  act(() => item('Dev').focus())
  await user.keyboard(keys)
  expect(menu()).toHaveAccessibleName('Dev')
  expect(within(menu()).getAllByRole('menuitem')[0]).toHaveFocus()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(item('Dev')).toHaveFocus()
  expect(nav()).toBeVisible()
})

test('the click that dismisses the menu navigates nothing and opens nothing', async () => {
  const user = shell()
  const before = groupId()
  await rightClick(user, item('Dev'))
  await user.click(item('Reading'))
  expect(screen.queryByRole('menu')).toBeNull()
  expect(groupId()).toBe(before)
  expect(open).not.toHaveBeenCalled()
  await user.click(item('Reading')) // the next click works again
  expect(groupId()).toBe(findGroup(useLibrary.getState().collection, item('Reading').dataset.groupId!)!.id)
})

test('touch long-press opens the menu; the click that ends the press picks nothing', async () => {
  vi.useFakeTimers()
  try {
    shell()
    const before = groupId()
    const dev = item('Dev')
    fireEvent.pointerDown(dev, { pointerType: 'touch', clientX: 20, clientY: 40 })
    act(() => vi.advanceTimersByTime(499))
    expect(screen.queryByRole('menu')).toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(menu()).toHaveAccessibleName('Dev')
    fireEvent.pointerUp(dev, { pointerType: 'touch' })
    fireEvent.click(dev)
    expect(groupId()).toBe(before)
    expect(menu()).toBeInTheDocument()
  } finally {
    vi.useRealTimers()
  }
})

test('a touch press that becomes a scroll opens nothing', () => {
  vi.useFakeTimers()
  try {
    shell()
    fireEvent.pointerDown(item('Dev'), { pointerType: 'touch' })
    fireEvent.pointerCancel(item('Dev'), { pointerType: 'touch' })
    act(() => vi.advanceTimersByTime(600))
    expect(screen.queryByRole('menu')).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

test('open all: a small group opens at once; a big one asks first (bulk-open confirm)', async () => {
  const user = shell()
  await rightClick(user, item('Pinned'))
  await user.click(within(menu()).getByRole('menuitem', { name: 'Open all in tabs' }))
  expect(open).toHaveBeenCalledTimes(2)
  open.mockClear()
  await rightClick(user, item('Dev'))
  await user.click(within(menu()).getByRole('menuitem', { name: 'Open all in tabs' }))
  const ask = screen.getByRole('dialog', { name: /^Open \d+ links in new tabs\?$/ })
  expect(open).not.toHaveBeenCalled()
  await user.click(within(ask).getByRole('button', { name: /^Open \d+ tabs$/ }))
  expect(open.mock.calls.length).toBeGreaterThan(3)
})

test('expand / collapse, new subgroup, edit, add link here', async () => {
  const user = shell()
  await rightClick(user, item('Dev'))
  await user.click(within(menu()).getByRole('menuitem', { name: /Collapse/ }))
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
  await rightClick(user, item('Dev'))
  await user.click(within(menu()).getByRole('menuitem', { name: /Expand/ }))
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'true')

  await rightClick(user, item('Dev'))
  await user.click(within(menu()).getByRole('menuitem', { name: 'New subgroup…' }))
  const sheet = screen.getByRole('dialog', { name: 'Add subgroup' })
  await user.type(within(sheet).getByLabelText('Name'), 'Go{Enter}')
  const dev = useLibrary.getState().collection.groups.find((g) => g.name === 'Dev')!
  expect(dev.groups.map((g) => g.name)).toContain('Go')

  await rightClick(user, item('Dev'))
  await user.click(within(menu()).getByRole('menuitem', { name: /Edit group/ }))
  expect(screen.getByRole('dialog', { name: /^Edit group/ })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  await rightClick(user, item('Dev'))
  await user.click(within(menu()).getByRole('menuitem', { name: 'Add link here' }))
  expect(screen.getByRole('dialog', { name: 'Add link' })).toBeInTheDocument()
})

test('a right click on a row while a sheet is open closes the sheet and opens the menu', async () => {
  const user = shell()
  await rightClick(user, item('Dev'))
  await user.click(within(menu()).getByRole('menuitem', { name: /Edit group/ }))
  expect(screen.getByRole('dialog', { name: /^Edit group/ })).toBeInTheDocument()
  await rightClick(user, item('Reading'))
  expect(screen.queryByRole('dialog', { name: /^Edit group/ })).toBeNull()
  expect(menu()).toHaveAccessibleName('Reading')
})

test('read-only: a group menu only opens all (and toggles)', async () => {
  const user = shell(undefined, true)
  await rightClick(user, item('Dev'))
  expect(labels()).toEqual(['Open all in tabs', 'Collapse'])
})

test('tag menu: show links with tag, open all', async () => {
  const user = shell()
  const tag = within(nav()).getByRole('button', { name: /^Tag work, / })
  await rightClick(user, tag)
  expect(menu()).toHaveAccessibleName('Tag work')
  expect(labels()).toEqual(['Show links with tag', 'Open all in tabs'])
  await user.click(within(menu()).getByRole('menuitem', { name: 'Show links with tag' }))
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('tag:work')
})

test('smart collection menu: open, open all, rename, delete', async () => {
  const user = shell((c) => {
    c.settings.smart = [{ id: 's1', name: 'Rusty', query: 'tag:dev/rust' }]
    c.settings.openTabsConfirmAbove = 100
  })
  const row = within(nav()).getByRole('button', { name: /^Rusty, smart collection, \d+ links?$/ })
  await rightClick(user, row)
  expect(labels()).toEqual(['Open', 'Open all in tabs', 'Rename…', 'Delete'])
  await user.click(within(menu()).getByRole('menuitem', { name: 'Open all in tabs' }))
  expect(open.mock.calls.map((c: unknown[]) => c[0])).toEqual(queryUrls(useLibrary.getState().collection, 'tag:dev/rust'))
  expect(open.mock.calls.length).toBeGreaterThan(2)
  await rightClick(user, row)
  await user.click(within(menu()).getByRole('menuitem', { name: 'Delete' }))
  expect(useLibrary.getState().collection.settings.smart).toEqual([])
})

test('trash menu: Empty Trash asks first', async () => {
  const user = shell()
  await rightClick(user, item('Dev'))
  await user.click(within(menu()).getByRole('menuitem', { name: 'Move group to Trash' }))
  await user.click(screen.getByRole('button', { name: 'Move to Trash' }))
  expect(useLibrary.getState().collection.trash).toHaveLength(1)
  await rightClick(user, within(nav()).getByRole('button', { name: /^Trash, / }))
  await user.click(within(menu()).getByRole('menuitem', { name: 'Empty Trash…' }))
  const ask = screen.getByRole('dialog', { name: 'Empty Trash' })
  await user.click(within(ask).getByRole('button', { name: 'Empty Trash' }))
  expect(useLibrary.getState().collection.trash).toEqual([])
})
