import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useToasts } from './kit/toast'
import type { Collection, Group } from '../model/types'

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
const find = () => within(nav()).getByRole('searchbox', { name: 'Find group' })
const rows = () => [...nav().querySelectorAll<HTMLElement>('[data-group-id]')]
const names = () => rows().map((b) => b.querySelector('.name')!.textContent)
const mk = (id: string, name: string, groups: Group[] = []): Group => ({ id, name, added: '2026-01-01T00:00:00Z', updated: '2026-01-01T00:00:00Z', links: [], groups })

test('six groups or fewer get no find box; more do', () => {
  const c = structuredClone(SAMPLE)
  c.groups = c.groups.slice(0, 3) // Pinned, Dev (Rust, Frontend, Infra), Games = 6
  load(c)
  const { unmount } = render(<Shell />)
  expect(within(nav()).queryByRole('searchbox', { name: 'Find group' })).toBeNull()
  unmount()
  load()
  render(<Shell />)
  expect(find()).toHaveAttribute('placeholder', 'Find group…')
})

test('typing keeps matches and their ancestors, highlights the match, counts matches', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(find(), 'RUS')
  expect(names()).toEqual(['Dev', 'Rust'])
  expect(rows()[0]).toHaveClass('ctx')
  expect(rows()[1]).not.toHaveClass('ctx')
  expect(rows()[1].querySelector('mark')).toHaveTextContent('Rus')
  expect(within(nav()).getByRole('status')).toHaveTextContent('1 group')
  await user.clear(find())
  await user.type(find(), 'e')
  expect(within(nav()).getByRole('status')).toHaveTextContent(/^\d+ groups$/)
})

test('Esc clears and restores the full tree with focus in the box; a second Esc leaves the box', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const all = names()
  await user.type(find(), 'front')
  expect(names()).toEqual(['Dev', 'Frontend'])
  await user.keyboard('{ArrowDown}{Escape}')
  expect(find()).toHaveValue('')
  expect(find()).toHaveFocus()
  expect(names()).toEqual(all)
  await user.type(find(), 'x')
  await user.click(within(nav()).getByRole('button', { name: 'Clear' }))
  expect(find()).toHaveValue('')
  expect(find()).toHaveFocus()
  await user.keyboard('{Escape}')
  expect(find()).not.toHaveFocus()
})

test('Enter in the box focuses the first result; Enter on a result selects it', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(find(), 'infra{Enter}')
  expect(document.activeElement).toBe(rows()[0])
  await user.keyboard('{ArrowDown}')
  expect(document.activeElement).toHaveAccessibleName(/^Infra, /)
  await user.keyboard('{ArrowUp}{ArrowUp}')
  expect(find()).toHaveFocus()
  await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
  expect(useLibrary.getState().selection.groupId).toBe(rows().find((r) => r.textContent?.includes('Infra'))!.dataset.groupId)
})

test('the list is one Tab stop', () => {
  render(<Shell />)
  expect(rows().filter((r) => r.tabIndex === 0)).toHaveLength(1)
})

test('no match offers to search links instead', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(find(), 'zzz')
  expect(rows()).toHaveLength(0)
  expect(within(nav()).getByRole('status')).toHaveTextContent("No groups match 'zzz'")
  await user.click(within(nav()).getByRole('button', { name: 'Search links instead' }))
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('zzz')
})

test('1000 groups render windowed; the selected group is always rendered', async () => {
  const c = structuredClone(SAMPLE)
  c.groups = Array.from({ length: 10 }, (_, i) => mk(`r${i}`, `Area ${i}`, Array.from({ length: 99 }, (_, j) => mk(`r${i}-${j}`, `Team ${i}.${j}`))))
  load(c)
  act(() => useLibrary.getState().select({ groupId: 'r9-98', linkId: null }))
  const user = userEvent.setup()
  render(<Shell />)
  expect(rows().length).toBeLessThan(200)
  expect(nav().querySelector('[data-group-id="r9-98"]')).toHaveAttribute('aria-current', 'true')
  await user.type(find(), 'team 4.5')
  // Team 4.5, Team 4.50 … Team 4.59 under Area 4
  expect(names()).toEqual(['Area 4', 'Team 4.5', ...Array.from({ length: 10 }, (_, k) => `Team 4.5${k}`)])
})
