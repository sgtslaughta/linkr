import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { isDragging, onDragEnd } from './Dnd'
import { MoveToMenu } from './MoveToMenu'
import { Toaster } from './kit/toast'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { findGroup, findLink } from '../model/tree'
import { tipText } from './tooltip/testkit'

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
  expect(lib().collection.groups.map((x) => x.name)).toEqual(['Daily', 'Dev', 'Work', 'Games', 'Reading'])
  act(() => onDragEnd({ active: { id: l(1) }, over: null }))
  expect(groupOf(l(1))).toBe('Dev')
})

test('moving a group into its own child shows an error toast', async () => {
  render(<Toaster />)
  act(() => onDragEnd({ active: { id: `group:${g(2)}` }, over: { id: `group:${g(3)}` } }))
  expect(screen.getByRole('log', { name: 'Errors' })).toHaveTextContent('Cannot move a group into itself')
  expect(findGroup(lib().collection, g(3))).toBeDefined()
  expect(lib().collection.groups[1].name).toBe('Dev')
})

test('MoveToMenu: typing Games and pressing Enter moves the link', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<MoveToMenu itemId={l(1)} onClose={onClose} />)
  const dlg = screen.getByRole('dialog', { name: 'Move GitHub to…' })
  const box = within(dlg).getByRole('searchbox', { name: 'Find a group' })
  expect(box).toHaveFocus()
  const moveBtn = within(dlg).getByRole('button', { name: 'Move' })
  expect(moveBtn).toBeOff()
  await user.type(box, 'gam')
  expect(within(dlg).getAllByRole('treeitem').map((t) => t.querySelector('.name')?.textContent)).toEqual(['Top level', 'Games'])
  expect(within(dlg).getByRole('treeitem', { name: 'Games' })).toHaveAttribute('aria-selected', 'true')
  expect(moveBtn).not.toBeOff()
  await user.keyboard('{Enter}')
  expect(groupOf(l(1))).toBe('Games')
  expect(onClose).toHaveBeenCalled()
})

test('MoveToMenu tree: arrows move, right expands, left collapses and goes to parent, typeahead', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<MoveToMenu itemId={l(60)} onClose={onClose} />)
  const tree = screen.getByRole('tree')
  const item = (name: string) => within(tree).getByRole('treeitem', { name })
  expect(item('Top level')).toHaveAttribute('aria-expanded', 'true')
  expect(item('Games')).toHaveAttribute('aria-disabled', 'true')
  expect(item('Games')).toHaveAttribute('title', 'Already in this group')
  await user.keyboard('{ArrowDown}')
  expect(item('Games')).toHaveFocus()
  await user.keyboard('{ArrowUp}')
  expect(item('Dev')).toHaveFocus()
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
  expect(within(tree).queryByRole('treeitem', { name: 'Rust' })).toBeNull()
  await user.keyboard('{ArrowRight}')
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'true')
  await user.keyboard('{ArrowRight}')
  expect(item('Rust')).toHaveFocus()
  expect(item('Rust')).toHaveAttribute('aria-level', '3')
  await user.keyboard('{ArrowLeft}')
  expect(item('Dev')).toHaveFocus()
  await user.keyboard('{ArrowLeft}')
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
  await user.keyboard('{ArrowLeft}')
  expect(item('Top level')).toHaveFocus()
  expect(item('Top level')).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getByRole('button', { name: 'Move' })).toBeOff()
  await user.keyboard('{Enter}')
  expect(groupOf(l(60))).toBe('Games')
  await user.keyboard('r')
  expect(item('Reading')).toHaveFocus()
  expect(item('Reading')).toHaveAttribute('aria-selected', 'true')
  await user.keyboard('{Enter}')
  expect(groupOf(l(60))).toBe('Reading')
  expect(onClose).toHaveBeenCalledOnce()
})

test('MoveToMenu: empty search state, Cancel and Esc close without moving', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<MoveToMenu itemId={l(1)} onClose={onClose} />)
  await user.type(screen.getByRole('searchbox'), 'zzz')
  expect(screen.getByText('No groups match “zzz”')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  await user.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalledTimes(2)
  expect(groupOf(l(1))).toBe('Dev')
})

test('MoveToMenu on a group: Top level is valid; itself and its children are disabled with a reason', async () => {
  const user = userEvent.setup()
  render(<MoveToMenu itemId={g(2)} onClose={() => {}} />)
  const tree = screen.getByRole('tree')
  expect(within(tree).getByRole('treeitem', { name: /Top level/ })).toHaveAttribute('aria-disabled', 'true')
  await user.type(screen.getByRole('searchbox'), 'rust')
  const rust = within(tree).getByRole('treeitem', { name: 'Rust' })
  expect(rust).toHaveAttribute('aria-disabled', 'true')
  expect(rust).toHaveAttribute('title', "Can't move a group into its own subgroup")
  expect(screen.getByRole('button', { name: 'Move' })).toBeOff()
  render(<MoveToMenu itemId={g(3)} onClose={() => {}} />)
  const top = within(screen.getAllByRole('tree')[1]).getByRole('treeitem', { name: 'Top level' })
  expect(top).not.toHaveAttribute('aria-disabled')
})

test('MoveToMenu: disabled rows carry a visible tag; a status line names the active row\'s reason', async () => {
  const user = userEvent.setup()
  render(<MoveToMenu itemId={l(60)} onClose={() => {}} />)
  const tree = screen.getByRole('tree')
  const item = (name: string) => within(tree).getByRole('treeitem', { name })
  expect(item('Games')).toHaveTextContent(/current/i)
  expect(item('Top level')).toHaveTextContent(/links need a group/i)
  expect(item('Reading').textContent).toBe('Reading')
  const why = screen.getByRole('status')
  // P3-058: the cursor starts on the current group; "Already in this group" waits until the user lands there
  expect(why).toHaveTextContent('Pick the group to move it to')
  await user.keyboard('{ArrowDown}{ArrowDown}')
  expect(item('Reading')).toHaveFocus()
  expect(why).toHaveTextContent('Enter moves it to Reading')
  await user.keyboard('{Home}')
  expect(why).toHaveTextContent('Links must be in a group')
})

test('MoveToMenu search: aria-expanded follows the shown rows; clearing keeps the active row and opens its branch', async () => {
  const user = userEvent.setup()
  render(<MoveToMenu itemId={l(60)} onClose={() => {}} />)
  const box = screen.getByRole('searchbox')
  expect(box).toHaveAttribute('aria-controls', screen.getByRole('tree').id)
  await user.type(box, 'dev')
  expect(screen.getByRole('treeitem', { name: 'Dev' })).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getByRole('treeitem', { name: 'Top level' })).toHaveAttribute('aria-expanded', 'true')
  await user.clear(box)
  await user.type(box, 'rust')
  expect(screen.getByRole('treeitem', { name: 'Rust' })).toHaveAttribute('aria-selected', 'true')
  await user.clear(box)
  expect(screen.getByRole('treeitem', { name: 'Dev' })).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('treeitem', { name: 'Rust' })).toHaveAttribute('aria-selected', 'true')
  await user.type(box, 'zzz')
  expect(box).not.toHaveAttribute('aria-controls')
})

test('MoveToMenu: the Trash button promises no Delete key', () => {
  render(<MoveToMenu itemId={l(60)} onClose={() => {}} onTrash={() => {}} />)
  expect(screen.getByRole('button', { name: 'Move to Trash' }).title).not.toMatch(/Delete\)/)
})

test('Move to… from the detail panel, and focus returns on close', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('treeitem', { name: /^Dev\b/ }))
  await user.click(within(screen.getByRole('grid')).getByRole('row', { name: /GitHub/ }))
  const btn = screen.getByRole('button', { name: 'Move to…' })
  expect(tipText(btn)).toBeTruthy()
  await user.click(btn)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await vi.waitFor(() => expect(btn).toHaveFocus())
})

test('read-only libraries disable Move to and dragging', async () => {
  act(() => lib().load(structuredClone(SAMPLE), true))
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('treeitem', { name: /^Dev\b/ }))
  await user.click(within(screen.getByRole('grid')).getByRole('row', { name: /GitHub/ }))
  expect(screen.getByRole('button', { name: 'Move to…' })).toBeOff()
  expect(screen.getAllByRole('button', { name: /^Drag / }).length).toBeGreaterThan(0) // the grip stays and explains why it can't drag
  expect(screen.queryByRole('button', { name: /^Move (GitHub|group Games)/ })).not.toBeInTheDocument()
})

async function shellAtDev() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('treeitem', { name: /^Dev\b/ }))
  return user
}

test('each row has its own Move to button', async () => {
  const user = await shellAtDev()
  const btn = screen.getByRole('button', { name: 'Move GitHub to…' })
  expect(tipText(btn)).toBeTruthy()
  await user.click(btn)
  expect(screen.getByRole('dialog', { name: /Move GitHub to/ })).toBeInTheDocument()
})

test('nav groups open Move to from their (pointer-only) button and from m', async () => {
  const user = await shellAtDev()
  const nav = screen.getByRole('navigation', { name: 'Library' })
  const btn = nav.querySelector<HTMLElement>('[aria-label="Move group Games…"]')! // pointer-only: aria-hidden in the tree
  expect(tipText(btn)).toBeTruthy()
  await user.click(btn)
  expect(screen.getByRole('dialog', { name: /Move Games to/ })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  act(() => within(nav).getByRole('treeitem', { name: /^Reading\b/ }).focus())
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
  await user.click(screen.getByRole('button', { name: 'Drag GitHub' })) // the grip selects without opening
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
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('treeitem', { name: /^Games\b/ }))
  expect(screen.getByRole('heading', { name: 'Games is empty' })).toBeInTheDocument()
  expect(screen.getByText('Drag links here or add one.')).toBeInTheDocument()
  await user.click(within(screen.getByRole('main').querySelector<HTMLElement>('.empty-state')!).getByRole('button', { name: 'Add link' }))
  expect(screen.getByRole('dialog', { name: 'Add link' })).toBeInTheDocument()
})

test('read-only empty group has no + Link action', async () => {
  const c = structuredClone(SAMPLE)
  c.groups[2].links = [] // Games
  act(() => lib().load(c, true))
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('treeitem', { name: /^Games\b/ }))
  expect(screen.getByRole('heading', { name: 'Games is empty' })).toBeInTheDocument()
  expect(within(screen.getByRole('main')).queryByRole('button', { name: '+ Link' })).not.toBeInTheDocument()
})

test('unmounting mid-drag resets the drag flag', async () => {
  const user = await shellAtDev()
  await user.click(screen.getByRole('button', { name: 'Drag GitHub' }))
  act(() => screen.getByRole('button', { name: 'Drag GitHub' }).focus())
  await user.keyboard(' ')
  expect(isDragging()).toBe(true)
  cleanup()
  expect(isDragging()).toBe(false)
})
