import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findLink } from '../../model/tree'
import type { Collection } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { Shell } from '../Shell'

const DEV = 'g_00000002'
const RS = 'l_00000002' // Rust std docs, short "rs"
const RS_URL = 'https://doc.rust-lang.org/std/'
const TAB = 'noopener,noreferrer'

let open: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  localStorage.clear()
  open = vi.spyOn(window, 'open').mockReturnValue(null)
})
afterEach(() => vi.restoreAllMocks())

function shell(edit: (c: Collection) => void = () => {}, readOnly = false) {
  const c = structuredClone(SAMPLE)
  edit(c)
  act(() => {
    useLibrary.getState().load(c, readOnly)
    useLibrary.getState().select({ groupId: DEV, linkId: null })
  })
  render(<Shell />)
  return userEvent.setup()
}
const asTable = (c: Collection) => void (c.settings.view = 'table')
const asTiles = (c: Collection) => void (c.settings.theme = { layout: { cardStyle: 'tile' } })
const row = () => document.getElementById(`row-${RS}`)!
const linkId = () => useLibrary.getState().selection.linkId
const menu = () => screen.getByRole('menu')

test.each([['list', undefined], ['table', asTable]] as const)('%s: a click opens the link in a new tab and selects it', async (_, edit) => {
  const user = shell(edit)
  await user.click(within(row()).getByText('Rust std docs'))
  expect(open).toHaveBeenCalledTimes(1)
  expect(open).toHaveBeenCalledWith(RS_URL, '_blank', TAB)
  expect(linkId()).toBe(RS)
})

test('a double click opens once; ctrl and middle clicks open too', async () => {
  const user = shell()
  await user.dblClick(within(row()).getByText('Rust std docs'))
  expect(open).toHaveBeenCalledTimes(1)
  await user.keyboard('{Control>}')
  await user.click(within(row()).getByText('Rust std docs'))
  await user.keyboard('{/Control}')
  expect(open).toHaveBeenCalledTimes(2)
  fireEvent.mouseDown(row(), { button: 1 })
  fireEvent(row(), new MouseEvent('auxclick', { bubbles: true, button: 1 }))
  expect(open).toHaveBeenCalledTimes(3)
})

test('a click on the drag grip selects without opening', async () => {
  const user = shell()
  await user.click(screen.getByRole('button', { name: 'Drag Rust std docs' }))
  expect(linkId()).toBe(RS)
  expect(open).not.toHaveBeenCalled()
})

test('an unsafe url never opens', async () => {
  const user = shell((c) => void (findLink(c, RS)!.link.url = 'javascript:alert(1)'))
  await user.click(within(row()).getByText('Rust std docs'))
  expect(open).not.toHaveBeenCalled()
})

test('the launch button opens once and keeps focus on the list', async () => {
  const user = shell()
  const list = screen.getByRole('listbox')
  act(() => list.focus())
  const btn = screen.getByRole('button', { name: 'Open Rust std docs' })
  expect(fireEvent.mouseDown(btn)).toBe(false) // default prevented: focus stays on the list
  await user.click(btn)
  expect(open).toHaveBeenCalledTimes(1)
})

test('table: every row has a launch button that is no tab stop and keeps grid focus (T17)', () => {
  shell(asTable)
  const btns = screen.getAllByRole('button', { name: /^Open / }).filter((b) => b.closest('tbody'))
  expect(btns.length).toBe(10)
  for (const b of btns) {
    expect(b).toHaveAttribute('tabindex', '-1')
    expect(fireEvent.mouseDown(b)).toBe(false)
  }
})

test.each([['list', undefined], ['table', asTable], ['tiles', asTiles]] as const)('%s: right click selects without opening and shows the row menu', async (_, edit) => {
  const user = shell(edit)
  await user.pointer({ keys: '[MouseRight]', target: within(row()).getByText('Rust std docs') })
  expect(open).not.toHaveBeenCalled()
  expect(linkId()).toBe(RS)
  expect(menu()).toHaveAccessibleName('Rust std docs')
  const items = within(menu()).getAllByRole('menuitem').map((i) => i.textContent)
  expect(items).toEqual(['Open', 'Open in new window', 'Copy URL', 'Edit…', 'Move to…M', 'Pin', 'Delete'])
  expect(within(menu()).getAllByRole('menuitem')[0]).toHaveFocus()
})

test('menu keys: arrows move, Esc closes and returns focus to the list', async () => {
  const user = shell()
  const list = screen.getByRole('listbox')
  act(() => list.focus())
  await user.pointer({ keys: '[MouseRight]', target: within(row()).getByText('Rust std docs') })
  await user.keyboard('{ArrowDown}')
  expect(within(menu()).getByRole('menuitem', { name: 'Open in new window' })).toHaveFocus()
  await user.keyboard('{End}')
  expect(within(menu()).getByRole('menuitem', { name: 'Delete' })).toHaveFocus()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).toBeNull()
  expect(list).toHaveFocus()
  expect(linkId()).toBe(RS)
})

test.each(['{Shift>}{F10}{/Shift}', '{ContextMenu}'])('%s opens the menu for the selected row', async (keys) => {
  const user = shell(asTable)
  act(() => screen.getByRole('grid').focus())
  await user.keyboard('jj')
  await user.keyboard(keys)
  expect(menu()).toHaveAccessibleName('Rust std docs')
  await user.keyboard('{Escape}')
  expect(screen.getByRole('grid')).toHaveFocus()
})

test('menu: open in a new window, pin in one undo step, move, delete', async () => {
  const user = shell()
  const at = () => user.pointer({ keys: '[MouseRight]', target: within(row()).getByText('Rust std docs') })
  await at()
  await user.click(within(menu()).getByRole('menuitem', { name: 'Open in new window' }))
  expect(open).toHaveBeenCalledWith(RS_URL, '_blank', `${TAB},popup`)
  await at()
  await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}')
  expect(findLink(useLibrary.getState().collection, RS)!.link.pinned).toBe(true)
  act(() => useLibrary.getState().undo())
  expect(findLink(useLibrary.getState().collection, RS)!.link.pinned).toBeFalsy()
  await at()
  await user.click(within(menu()).getByRole('menuitem', { name: /Move to/ }))
  expect(screen.getByRole('dialog', { name: /Move Rust std docs to/ })).toBeInTheDocument()
})

test('menu: delete moves the link to Trash; edit opens the form', async () => {
  const user = shell()
  await user.pointer({ keys: '[MouseRight]', target: within(row()).getByText('Rust std docs') })
  await user.click(within(menu()).getByRole('menuitem', { name: 'Edit…' }))
  expect(screen.getByRole('dialog', { name: 'Edit link' })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  await user.pointer({ keys: '[MouseRight]', target: within(row()).getByText('Rust std docs') })
  await user.click(within(menu()).getByRole('menuitem', { name: 'Delete' }))
  expect(findLink(useLibrary.getState().collection, RS)).toBeUndefined()
})

test('read-only: the menu only opens and copies', async () => {
  const user = shell(undefined, true)
  await user.pointer({ keys: '[MouseRight]', target: within(row()).getByText('Rust std docs') })
  expect(within(menu()).getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Open', 'Open in new window', 'Copy URL'])
})

test('rows drop the theme prefix and carry the full short name as a tooltip', () => {
  shell()
  const short = row().querySelector('.short')!
  expect(short).toHaveTextContent(/^RS$/)
  expect(short).toHaveAttribute('title', 'RS')
})
