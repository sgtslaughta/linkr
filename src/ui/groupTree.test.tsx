import { hoverTip } from './tooltip/testkit'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useToasts } from './kit/toast'
import type { Collection, Group } from '../model/types'
import { collapseKey } from './groupCollapse'
import { DndShell } from './Dnd'
import { GroupList } from './GroupList'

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

test('a flat DOM with ARIA tree semantics: levels, positions, expanded state, full path as the tooltip', async () => {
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
  expect(await hoverTip(userEvent.setup(), rust)).toMatch(/^Dev › Rust/)
  expect(await hoverTip(userEvent.setup(), dev)).toMatch(/^Dev · 3 subgroups/)
  expect(within(tree()).getAllByRole('treeitem').filter((r) => r.tabIndex === 0)).toHaveLength(1)
})

test('link counts in names say "1 link", "2 links"', () => {
  render(<Shell />)
  expect(within(tree()).getByRole('treeitem', { name: 'Infra, 1 link' })).toBeInTheDocument()
  expect(within(tree()).getByRole('treeitem', { name: 'Rust, 2 links' })).toBeInTheDocument()
})

test('the chevron collapses a group, which keeps its own count; the state survives a reload', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<Shell />)
  const own = item('Dev').querySelector('.count')!.textContent
  await user.click(chev('Dev'))
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
  expect(names()).not.toContain('Rust')
  // I3 (R1): still the group's own count; the subgroups' links are in the name and tooltip
  expect(item('Dev').querySelector('.count')).toHaveTextContent(own!)
  expect(item('Dev')).toHaveAccessibleName(new RegExp(`^Dev, ${own} links · \\d+ in subgroups$`))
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

function big() {
  const c = structuredClone(SAMPLE)
  c.groups = Array.from({ length: 6 }, (_, i) => mk(`r${i}`, `Area ${i}`, Array.from({ length: 9 }, (_, j) => mk(`r${i}-${j}`, `Team ${i}.${j}`, [mk(`r${i}-${j}-x`, `Leaf ${i}.${j}`)]))))
  load(c)
}

test('a big library opens at the top level only, the shown group visible; first view writes nothing', () => {
  big()
  act(() => useLibrary.getState().select({ groupId: 'r2-3-x', linkId: null }))
  render(<Shell />)
  expect(item('Area 0')).toHaveAttribute('aria-expanded', 'true')
  expect(item('Team 0.0')).toHaveAttribute('aria-expanded', 'false')
  expect(names()).not.toContain('Leaf 0.0')
  expect(item('Leaf 2.3')).toHaveAttribute('aria-current', 'true')
  expect(stored()).toBeNull()
})

test('a selection change reveals its path and saves that', () => {
  big()
  act(() => useLibrary.getState().select({ groupId: 'r2-3-x', linkId: null }))
  render(<Shell />)
  // picked elsewhere (search, palette, Move)
  act(() => useLibrary.getState().select({ groupId: 'r4-1-x', linkId: null }))
  expect(item('Leaf 4.1')).toHaveAttribute('aria-current', 'true')
  expect(stored()).not.toContain('r4-1')
  expect(stored()).toContain('r0-0')
})

async function pickFromPalette(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.keyboard('{Control>}k{/Control}')
  await user.keyboard(name)
  const dialog = screen.getByRole('dialog', { name: 'Command palette' })
  await user.click(within(within(dialog).getByRole('group', { name: 'Groups' })).getByRole('option', { name: new RegExp(`(^| / )${name}$`) }))
}

test('from a tag filter (no group shown), a palette pick under a collapsed branch is revealed and saved', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(chev('Dev'))
  const dev = idOf('Dev')
  await user.click(within(nav()).getByRole('button', { name: /^Tag work/ }))
  expect(within(tree()).queryAllByRole('treeitem', { current: true })).toEqual([])
  await pickFromPalette(user, 'Rust')
  expect(item('Rust')).toHaveAttribute('aria-current', 'true')
  expect(stored()).not.toContain(dev)
})

test('mounted with no group shown, the first pick still reveals (null is not a library load)', () => {
  const groups = () => useLibrary.getState().collection.groups
  const rust = groups()[1].groups[0].id
  localStorage.setItem(collapseKey('sample'), JSON.stringify([groups()[1].id]))
  const view = (groupId: string | null) => (
    <DndShell>
      <nav aria-label="Library">
        <GroupList groups={groups()} groupId={groupId} onGroup={() => {}} menuActions={{ openUrls: () => {} }} onSearch={() => {}} />
      </nav>
    </DndShell>
  )
  const { rerender } = render(view(null))
  expect(names()).not.toContain('Rust')
  rerender(view(rust))
  expect(item('Rust')).toHaveAttribute('aria-current', 'true')
  expect(stored()).toEqual([])
})

test('from Trash, a palette pick under a collapsed branch is revealed', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(chev('Dev'))
  await user.click(within(nav()).getByRole('button', { name: /^Trash/ }))
  await pickFromPalette(user, 'Rust')
  expect(item('Rust')).toHaveAttribute('aria-current', 'true')
})

test('a library load that brings a selection writes nothing; a pick before the load lands is revealed', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(chev('Dev'))
  const before = stored()
  const rust = useLibrary.getState().collection.groups[1].groups[0].id
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: rust, linkId: null })
  })
  expect(stored()).toEqual(before)
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
  // in flight: the pick lands on the old library, the load follows
  act(() => useLibrary.getState().select({ groupId: useLibrary.getState().collection.groups[0].id, linkId: null }))
  act(() => useLibrary.getState().select({ groupId: rust, linkId: null }))
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
  expect(item('Rust')).toHaveAttribute('aria-current', 'true')
  expect(stored()).toEqual([])
})

test('collapsing an ancestor of the selection is kept, marked, and survives a remount', async () => {
  const user = userEvent.setup()
  act(() => useLibrary.getState().select({ groupId: useLibrary.getState().collection.groups[1].groups[0].id, linkId: null }))
  const { unmount } = render(<Shell />)
  item('Rust').focus()
  await user.click(chev('Dev'))
  expect(names()).not.toContain('Rust')
  const dev = item('Dev')
  expect(dev).toHaveAttribute('aria-description', 'contains selected group')
  expect(dev).toHaveClass('has-sel')
  // the list's Tab stop moves up to the collapsed row
  expect(dev.tabIndex).toBe(0)
  expect(stored()).toEqual([idOf('Dev')])
  unmount()
  render(<Shell />)
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
  expect(names()).not.toContain('Rust')
})

test('the tree owns only treeitems; the heading names just the section', () => {
  render(<Shell />)
  expect(within(tree()).queryAllByRole('button')).toEqual([])
  expect(within(nav()).getByRole('heading', { name: /^Groups/ })).not.toHaveAccessibleName(/Expand|Collapse/)
})

test('while filtering, a match with no matching children is a plain row with its own count', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(within(nav()).getByRole('searchbox', { name: 'Find group' }), 'dev')
  expect(names()).toEqual(['Dev'])
  expect(item('Dev')).not.toHaveAttribute('aria-expanded')
  expect(item('Dev').querySelector('.nav-chev')).toBeNull()
  const own = useLibrary.getState().collection.groups[1].links.filter((l) => !l.archived).length
  expect(item('Dev').querySelector('.count')).toHaveTextContent(String(own))
})

test('another tab\'s change is picked up', () => {
  render(<Shell />)
  const id = idOf('Dev')
  act(() => {
    localStorage.setItem(collapseKey('sample'), JSON.stringify([id]))
    window.dispatchEvent(new StorageEvent('storage', { key: collapseKey('sample') }))
  })
  expect(item('Dev')).toHaveAttribute('aria-expanded', 'false')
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
  expect(await hoverTip(user, row)).toMatch(/^Quarterly planning meeting notes archive/)
})

test('stored ids that no longer exist are pruned on the next write', async () => {
  localStorage.setItem(collapseKey('sample'), JSON.stringify(['gone']))
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(chev('Dev'))
  expect(stored()).toEqual([idOf('Dev')])
})
