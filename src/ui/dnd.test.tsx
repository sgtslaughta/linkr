import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { isDragging, onDragEnd } from './Dnd'
import { MoveToMenu } from './MoveToMenu'
import { Toaster } from './kit/toast'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { findGroup, findLink } from '../model/tree'

const l = (n: number) => `l_${n.toString(36).padStart(8, '0')}`
const g = (n: number) => `g_${n.toString(36).padStart(8, '0')}`
const lib = () => useLibrary.getState()
const groupOf = (id: string) => findLink(lib().collection, id)?.group.name
const linkIds = (gid: string) => findGroup(lib().collection, gid)!.links.map((x) => x.id)

beforeEach(() => {
  act(() => {
    lib().load(structuredClone(SAMPLE))
    lib().select({ groupId: null, linkId: null })
  })
})

test('dropping a link on a nav group moves it to the end of that group', () => {
  act(() => onDragEnd({ active: { id: l(1) }, over: { id: `group:${g(6)}` } }))
  expect(groupOf(l(1))).toBe('Games')
  expect(linkIds(g(6)).at(-1)).toBe(l(1))
  expect(lib().canUndo).toBe(true)
})

test('dropping a link on another row reorders within the list', () => {
  act(() => onDragEnd({ active: { id: l(1) }, over: { id: l(3) } }))
  expect(linkIds(g(2)).slice(0, 3)).toEqual([l(2), l(3), l(1)])
  act(() => onDragEnd({ active: { id: l(3) }, over: { id: l(2) } }))
  expect(linkIds(g(2)).slice(0, 3)).toEqual([l(3), l(2), l(1)])
})

test('dropping a group on a sibling reorders; nothing happens without a target', () => {
  act(() => onDragEnd({ active: { id: `group:${g(8)}` }, over: { id: `group:${g(6)}` } }))
  expect(lib().collection.groups.map((x) => x.name)).toEqual(['Pinned', 'Dev', 'Work', 'Games', 'Reading'])
  act(() => onDragEnd({ active: { id: l(1) }, over: null }))
  expect(groupOf(l(1))).toBe('Dev')
})

test('moving a group into its own child shows an error toast', async () => {
  render(<Toaster />)
  act(() => onDragEnd({ active: { id: `group:${g(2)}` }, over: { id: `group:${g(3)}` } }))
  expect(screen.getByRole('status', { name: 'Notifications' })).toHaveTextContent('Cannot move a group into itself')
  expect(findGroup(lib().collection, g(3))).toBeDefined()
  expect(lib().collection.groups[1].name).toBe('Dev')
})

test('MoveToMenu: typing Games and pressing Enter moves the link', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<MoveToMenu itemId={l(1)} onClose={onClose} />)
  const dlg = screen.getByRole('dialog', { name: /Move GitHub to/ })
  expect(dlg).toHaveAttribute('aria-modal', 'true')
  const box = within(dlg).getByRole('combobox')
  expect(box).toHaveFocus()
  await user.type(box, 'gam')
  expect(within(dlg).getAllByRole('option')).toHaveLength(1)
  await user.keyboard('{Enter}')
  expect(groupOf(l(1))).toBe('Games')
  expect(onClose).toHaveBeenCalled()
})

test('MoveToMenu: arrow keys pick, empty state, Esc closes', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<MoveToMenu itemId={l(1)} onClose={onClose} />)
  const box = screen.getByRole('combobox')
  await user.keyboard('{ArrowDown}')
  const active = document.getElementById(box.getAttribute('aria-activedescendant')!)
  expect(active).toHaveAttribute('aria-selected', 'true')
  expect(active).toHaveTextContent('Dev')
  await user.type(box, 'zzz')
  expect(screen.getByText('No groups match')).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalled()
  expect(groupOf(l(1))).toBe('Dev')
})

test('MoveToMenu on a group offers Top level and hides itself and its children', () => {
  render(<MoveToMenu itemId={g(2)} onClose={() => {}} />)
  const names = screen.getAllByRole('option').map((o) => o.textContent)
  expect(names[0]).toMatch(/Top level/)
  expect(names.join()).not.toMatch(/Dev|Rust/)
})

test('Move to… from the detail panel, and focus returns on close', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('button', { name: /^Dev\b/ }))
  await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: /GitHub/ }))
  const btn = screen.getByRole('button', { name: 'Move to…' })
  expect(btn).toHaveAttribute('title')
  await user.click(btn)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await vi.waitFor(() => expect(btn).toHaveFocus())
})

test('read-only libraries disable Move to and dragging', async () => {
  act(() => lib().load(structuredClone(SAMPLE), true))
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('button', { name: /^Dev\b/ }))
  await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: /GitHub/ }))
  expect(screen.getByRole('button', { name: 'Move to…' })).toBeDisabled()
  expect(screen.queryByRole('button', { name: /^Drag / })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Move (GitHub|group Games)/ })).not.toBeInTheDocument()
})

async function shellAtDev() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('button', { name: /^Dev\b/ }))
  return user
}

test('each row has its own Move to button', async () => {
  const user = await shellAtDev()
  const btn = screen.getByRole('button', { name: 'Move GitHub to…' })
  expect(btn).toHaveAttribute('title')
  await user.click(btn)
  expect(screen.getByRole('dialog', { name: /Move GitHub to/ })).toBeInTheDocument()
})

test('nav groups open Move to from their button and from m', async () => {
  const user = await shellAtDev()
  const nav = screen.getByRole('navigation', { name: 'Library' })
  const btn = within(nav).getByRole('button', { name: 'Move group Games…' })
  expect(btn).toHaveAttribute('title')
  await user.click(btn)
  expect(screen.getByRole('dialog', { name: /Move Games to/ })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  act(() => within(nav).getByRole('button', { name: /^Reading\b/ }).focus())
  await user.keyboard('m')
  expect(screen.getByRole('dialog', { name: /Move Reading to/ })).toBeInTheDocument()
})

test('non-manual sort shows no Drag buttons but keeps Move to', async () => {
  act(() => lib().edit((d) => void (findGroup(d, g(2))!.sort = 'title')))
  await shellAtDev()
  expect(screen.queryByRole('button', { name: /^Drag / })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Move GitHub to…' })).toBeInTheDocument()
})

test('shortcuts pause during a keyboard drag', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = await shellAtDev()
  await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: /GitHub/ }))
  act(() => screen.getByRole('button', { name: 'Drag GitHub' }).focus())
  await user.keyboard(' ')
  await user.keyboard('mo')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(open).not.toHaveBeenCalled()
  await user.keyboard('{Escape}')
  await user.keyboard('m')
  expect(screen.getByRole('dialog', { name: /Move GitHub to/ })).toBeInTheDocument()
  open.mockRestore()
})

test('an empty group explains how to fill it and offers + Link', async () => {
  act(() => lib().edit((d) => void (findGroup(d, g(6))!.links = [])))
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('button', { name: /^Games\b/ }))
  expect(screen.getByRole('heading', { name: 'No links here' })).toBeInTheDocument()
  expect(screen.getByText('Add a link with + Link, drop a URL here, or move links in with Move to.')).toBeInTheDocument()
  const add = within(screen.getByRole('main')).getByRole('button', { name: '+ Link' })
  expect(add).toHaveAttribute('title')
  await user.click(add)
  expect(screen.getByRole('dialog', { name: 'Add link' })).toBeInTheDocument()
})

test('read-only empty group has no + Link action', async () => {
  const c = structuredClone(SAMPLE)
  c.groups[2].links = [] // Games
  act(() => lib().load(c, true))
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('button', { name: /^Games\b/ }))
  expect(screen.getByRole('heading', { name: 'No links here' })).toBeInTheDocument()
  expect(within(screen.getByRole('main')).queryByRole('button', { name: '+ Link' })).not.toBeInTheDocument()
})

test('unmounting mid-drag resets the drag flag', async () => {
  const user = await shellAtDev()
  await user.click(within(screen.getByRole('listbox')).getByRole('option', { name: /GitHub/ }))
  act(() => screen.getByRole('button', { name: 'Drag GitHub' }).focus())
  await user.keyboard(' ')
  expect(isDragging()).toBe(true)
  cleanup()
  expect(isDragging()).toBe(false)
})
