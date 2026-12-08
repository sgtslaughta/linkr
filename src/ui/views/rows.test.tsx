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

const VIEWS = [['list', undefined], ['table', asTable], ['tiles', asTiles]] as const
const title = () => within(row()).getByRole('link', { name: 'Rust std docs' })
const body = () => within(row()).getByText('doc.rust-lang.org') // the domain: row body, not the title

test.each(VIEWS)('%s: a click on the row body only selects it (the detail pane shows it)', async (_, edit) => {
  const user = shell(edit)
  await user.click(body())
  expect(open).not.toHaveBeenCalled()
  expect(linkId()).toBe(RS)
  expect(screen.getByRole('complementary', { name: 'Link detail' })).toHaveTextContent('doc.rust-lang.org')
})

test.each(VIEWS)('%s: the title is a link; a click opens it in a new tab and selects the row', async (_, edit) => {
  const user = shell(edit)
  expect(title()).toHaveAttribute('href', RS_URL)
  expect(title()).toHaveAttribute('tabindex', '-1')
  await user.click(title())
  expect(open).toHaveBeenCalledTimes(1)
  expect(open).toHaveBeenCalledWith(RS_URL, '_blank', TAB)
  expect(linkId()).toBe(RS)
})

test.each(VIEWS)('%s: the Open button opens once', async (_, edit) => {
  const user = shell(edit)
  await user.click(within(row()).getByRole('button', { name: 'Open Rust std docs' }))
  expect(open).toHaveBeenCalledTimes(1)
})

test('a double click opens once, on the body or the title', async () => {
  const user = shell()
  await user.dblClick(body())
  expect(open).toHaveBeenCalledTimes(1)
  await user.dblClick(title())
  expect(open).toHaveBeenCalledTimes(2)
})

test('ctrl, cmd and middle clicks on the title are left to the browser (background tab of the safe href)', () => {
  shell()
  expect(fireEvent.click(title(), { ctrlKey: true })).toBe(true) // default kept: the browser opens the href
  expect(fireEvent.click(title(), { metaKey: true })).toBe(true)
  fireEvent(title(), new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }))
  expect(open).not.toHaveBeenCalled() // never twice
  expect(linkId()).toBe(RS)
})

test('a middle click on the row body opens nothing', () => {
  shell()
  fireEvent(body(), new MouseEvent('auxclick', { bubbles: true, button: 1 }))
  expect(open).not.toHaveBeenCalled()
})

test('a press on the title keeps focus on the list and can still start a drag', () => {
  shell()
  expect(fireEvent.mouseDown(title())).toBe(true) // not prevented: dnd-kit ignores prevented presses
  act(() => title().focus())
  expect(screen.getByRole('grid')).toHaveFocus()
})

test('a click on the drag grip selects without opening', async () => {
  const user = shell()
  await user.click(screen.getByRole('button', { name: 'Drag Rust std docs' }))
  expect(linkId()).toBe(RS)
  expect(open).not.toHaveBeenCalled()
})

test('an unsafe url never opens', async () => {
  const user = shell((c) => void (findLink(c, RS)!.link.url = 'javascript:alert(1)'))
  const t = within(row()).getByText('Rust std docs')
  expect(t).not.toHaveAttribute('href')
  await user.click(t)
  expect(open).not.toHaveBeenCalled()
})

test('the launch button opens once and keeps focus on the list', async () => {
  const user = shell()
  const list = screen.getByRole('grid')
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
  expect(items).toEqual(['OpenEnter', 'Open in new window', 'Copy URL', 'Edit…E', 'Move to…M', 'Pin', 'DeleteDelete'])
  expect(within(menu()).getAllByRole('menuitem')[0]).toHaveFocus()
})

test('menu keys: arrows move, Esc closes and returns focus to the list', async () => {
  const user = shell()
  const list = screen.getByRole('grid')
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
  expect(within(menu()).getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['OpenEnter', 'Open in new window', 'Copy URL'])
})

test('rows lead with the catalog number (LR- prefix, P2-005); the tooltip is the bare shortname (the prefix is decoration)', () => {
  shell()
  const short = row().querySelector('.short')!
  expect(short).toHaveTextContent(/^LR-RS$/)
  expect(short).toHaveAttribute('title', 'RS')
})

const GH = 'l_00000001'
const rightClick = (user: ReturnType<typeof shell>) => user.pointer({ keys: '[MouseRight]', target: within(row()).getByText('Rust std docs') })
const ghTitle = () => within(document.getElementById(`row-${GH}`)!).getByText('GitHub')

test('a click away from the menu closes it without opening the row it lands on (I1)', async () => {
  const user = shell()
  await rightClick(user)
  await user.click(ghTitle())
  expect(screen.queryByRole('menu')).toBeNull()
  expect(open).not.toHaveBeenCalled()
  await user.click(ghTitle()) // the next click opens again
  expect(open).toHaveBeenCalledTimes(1)
})

test.each(['mouse', 'touch'])('%s: a click away whose click lands after pointerup still opens nothing (I1)', async (pointerType) => {
  const user = shell()
  await rightClick(user)
  const target = ghTitle()
  fireEvent.pointerDown(target, { pointerType, button: 0 })
  fireEvent.pointerUp(target, { pointerType, button: 0 })
  await new Promise((r) => setTimeout(r, 20)) // touch: the click comes 2-14 ms later
  fireEvent.click(target)
  expect(screen.queryByRole('menu')).toBeNull()
  expect(open).not.toHaveBeenCalled()
})

test('only text selected during the press stops the open (M1)', () => {
  shell()
  const title = within(row()).getByText('Rust std docs')
  getSelection()!.selectAllChildren(title) // left over, e.g. from a double click
  fireEvent.pointerDown(title)
  fireEvent.click(title)
  expect(open).toHaveBeenCalledTimes(1)
  getSelection()!.removeAllRanges()
  fireEvent.pointerDown(title)
  getSelection()!.selectAllChildren(title) // dragged out during this press
  fireEvent.click(title)
  expect(open).toHaveBeenCalledTimes(1)
  getSelection()!.removeAllRanges()
})

test.each(['scroll', 'resize'])('the menu closes on %s (M3)', async (ev) => {
  const user = shell()
  await rightClick(user)
  await new Promise((r) => setTimeout(r, 160)) // past the grace for the row's own scroll into view
  fireEvent(ev === 'scroll' ? screen.getByRole('grid') : window, new Event(ev))
  expect(screen.queryByRole('menu')).toBeNull()
})

test('a rebound shortcut shows in the menu (M4)', async () => {
  const user = shell((c) => void (c.settings.shortcuts = { edit: 'shift+e' }))
  await rightClick(user)
  expect(within(menu()).getByRole('menuitem', { name: 'Edit…' })).toHaveTextContent('Shift+E')
})

test('a middle click on the Move button or the grip does not open the link (M5)', () => {
  shell()
  for (const name of ['Move Rust std docs to…', 'Drag Rust std docs']) {
    fireEvent(screen.getByRole('button', { name }), new MouseEvent('auxclick', { bubbles: true, button: 1 }))
  }
  expect(open).not.toHaveBeenCalled()
})
