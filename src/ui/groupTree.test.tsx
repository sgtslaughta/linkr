import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useToasts } from './kit/toast'
import type { Collection, Group } from '../model/types'
import { collapseKey } from './groupCollapse'

function load(c: Collection = structuredClone(SAMPLE)) {
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: null, linkId: null })
    useToasts.setState({ items: [] })
  })
}

beforeEach(() => {
  localStorage.clear()
  load()
})

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const tree = () => within(nav()).getByRole('tree', { name: 'Groups' })
const item = (name: string) => within(tree()).getByRole('treeitem', { name: new RegExp(`^${name}, `) })
const names = () => within(tree()).queryAllByRole('treeitem').map((b) => b.querySelector('.name')!.textContent)
const chev = (name: string) => item(name).querySelector<HTMLElement>('.nav-chev')!
const stored = () => JSON.parse(localStorage.getItem(collapseKey('sample')) ?? 'null') as string[] | null
const idOf = (name: string) => item(name).dataset.groupId!
const mk = (id: string, name: string, groups: Group[] = []): Group => ({ id, name, added: '2026-01-01T00:00:00Z', updated: '2026-01-01T00:00:00Z', links: [], groups })

test('a flat DOM with ARIA tree semantics: levels, positions, expanded state, full path as the tooltip', () => {
  render(<Shell />)
  const dev = item('Dev')
  expect(dev).toHaveAttribute('aria-level', '1')
  expect(dev).toHaveAttribute('aria-posinset', '2')
  expect(dev).toHaveAttribute('aria-setsize', '5')
  expect(dev).toHaveAttribute('aria-expanded', 'true')
  const rust = item('Rust')
  expect(rust).toHaveAttribute('aria-level', '2')
  expect(rust).toHaveAttribute('aria-posinset', '1')
  expect(rust).toHaveAttribute('aria-setsize', '3')
  expect(rust).not.toHaveAttribute('aria-expanded')
  expect(rust.title).toMatch(/^Dev › Rust/)
  expect(dev.title).toMatch(/^Dev · 3 subgroups/)
  expect(within(tree()).getAllByRole('treeitem').filter((r) => r.tabIndex === 0)).toHaveLength(1)
})

test('the chevron collapses a group, which then counts its whole subtree; the state survives a reload', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<Shell />)
  const own = item('Dev').querySelector('.count')!.textContent
  await user.click(chev('Dev'))
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
  expect(names()).not.toContain('Rust')
  expect(Number(item('Dev').querySelector('.count')!.textContent)).toBeGreaterThan(Number(own))
  expect(useLibrary.getState().selection.groupId).toBeNull() // the chevron doesn't select
  expect(stored()).toEqual([idOf('Dev')])
  unmount()
  render(<Shell />)
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
})

test('arrows: Left collapses or goes to the parent, Right expands or goes to the first child', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  item('Dev').focus()
  await user.keyboard('{ArrowLeft}')
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
  await user.keyboard('{ArrowRight}')
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'true')
  expect(item('Dev')).toHaveFocus()
  await user.keyboard('{ArrowRight}')
  expect(item('Rust')).toHaveFocus()
  await user.keyboard('{ArrowLeft}')
  expect(item('Dev')).toHaveFocus()
})

test('a filter opens the matching paths without touching the stored state; clearing restores it', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(chev('Dev'))
  const before = stored()
  const find = within(nav()).getByRole('searchbox', { name: 'Find group' })
  await user.type(find, 'rust')
  expect(names()).toEqual(['Dev', 'Rust'])
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'true')
  expect(stored()).toEqual(before)
  await user.keyboard('{Escape}')
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
  expect(names()).not.toContain('Rust')
})

test('Expand all and Collapse all from the section header', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('button', { name: 'Collapse all groups' }))
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
  expect(item('Work')).not.toHaveAttribute('aria-expanded')
  expect(names()).not.toContain('Rust')
  await user.click(within(nav()).getByRole('button', { name: 'Expand all groups' }))
  expect(names()).toContain('Rust')
})

test('a big library opens at the top level only; the shown group always has its path open', () => {
  const c = structuredClone(SAMPLE)
  c.groups = Array.from({ length: 6 }, (_, i) => mk(`r${i}`, `Area ${i}`, Array.from({ length: 9 }, (_, j) => mk(`r${i}-${j}`, `Team ${i}.${j}`, [mk(`r${i}-${j}-x`, `Leaf ${i}.${j}`)]))))
  load(c)
  act(() => useLibrary.getState().select({ groupId: 'r2-3-x', linkId: null }))
  render(<Shell />)
  expect(item('Area 0')).toHaveAttribute('aria-expanded', 'true')
  expect(item('Team 0.0')).toHaveAttribute('aria-expanded', 'false')
  expect(names()).not.toContain('Leaf 0.0')
  expect(item('Team 2.3')).toHaveAttribute('aria-expanded', 'true')
  expect(item('Leaf 2.3')).toHaveAttribute('aria-current', 'true')
  // picked elsewhere (search, palette, Move): its path opens too
  act(() => useLibrary.getState().select({ groupId: 'r4-1-x', linkId: null }))
  expect(item('Leaf 4.1')).toHaveAttribute('aria-current', 'true')
})

test('a match deep in a long name stays visible: the name starts at "…"', async () => {
  const c = structuredClone(SAMPLE)
  c.groups[0].name = 'Quarterly planning meeting notes archive'
  load(c)
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(within(nav()).getByRole('searchbox', { name: 'Find group' }), 'archive')
  const row = item('Quarterly planning meeting notes archive')
  expect(row.querySelector('.name')).toHaveTextContent(/^…tes archive$/)
  expect(row.querySelector('mark')).toHaveTextContent('archive')
  expect(row.title).toMatch(/^Quarterly planning meeting notes archive/)
})

test('stored ids that no longer exist are pruned on the next write', async () => {
  localStorage.setItem(collapseKey('sample'), JSON.stringify(['gone']))
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(chev('Dev'))
  expect(stored()).toEqual([idOf('Dev')])
})
