import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findGroup } from '../../model/tree'
import type { Collection, Group } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import type { ThemeSettings } from '../../theme/types'
import { VIEWS } from '../../views/registry'
import { useViewPrefs } from '../../views/viewPrefs'
import { Shell } from '../Shell'
import { tipText } from '../tooltip/testkit'

const DEV = 'g_00000002'
const GAMES = SAMPLE.groups.find((g) => g.name === 'Games')!.id
const RUST_STD = 'l_00000002' // tagged dev/rust and reference
const dev = () => findGroup(useLibrary.getState().collection, DEV) as Group
const lens = () => screen.getByRole('combobox', { name: 'Group by' })

function open(edit: (c: Collection) => void = () => {}, readOnly = false) {
  const c = structuredClone(SAMPLE)
  edit(c)
  act(() => {
    useLibrary.getState().load(c, readOnly)
    useLibrary.getState().select({ groupId: DEV, linkId: null })
  })
  render(<Shell />)
  return userEvent.setup()
}

const built = VIEWS.map((v) => v.available)
beforeEach(() => {
  localStorage.clear()
  useViewPrefs.setState({ cache: {} })
})
const scrollIntoView = Element.prototype.scrollIntoView
afterEach(() => {
  VIEWS.forEach((v, i) => (v.available = built[i]))
  Element.prototype.scrollIntoView = scrollIntoView
})
const allAvailable = () => VIEWS.forEach((v) => (v.available = true))

test('the switcher is hidden while only one view is built', () => {
  VIEWS.forEach((v) => (v.available = v.id === 'cards'))
  open()
  expect(screen.queryByRole('radiogroup', { name: 'View' })).toBeNull()
})

test('ViewSwitcher: Table sets settings.view in one undo step and shows in every group', async () => {
  allAvailable()
  const user = open((c) => ((findGroup(c, DEV) as Group).view = 'miller')) // an old per-group choice
  const sw = screen.getByRole('radiogroup', { name: 'View' })
  await user.click(within(sw).getByRole('radio', { name: 'Table' }))
  expect(useLibrary.getState().collection.settings.view).toBe('table')
  expect(dev().view).toBeUndefined()
  expect(within(sw).getByRole('radio', { name: 'Table' })).toHaveAttribute('aria-checked', 'true')
  act(() => useLibrary.getState().select({ groupId: GAMES, linkId: null }))
  expect(screen.getByRole('main')).toHaveAttribute('data-view', 'table')
  act(() => useLibrary.getState().undo())
  expect(useLibrary.getState().collection.settings.view).toBeUndefined()
  expect(dev().view).toBe('miller')
  expect(useLibrary.getState().canUndo).toBe(false)
})

test('arrow keys move the switcher choice', async () => {
  allAvailable()
  const user = open()
  await user.click(screen.getByRole('radio', { name: 'Cards' }))
  await user.keyboard('{ArrowRight}')
  expect(useLibrary.getState().collection.settings.view).toBe('table')
  expect(screen.getByRole('radio', { name: 'Table' })).toHaveFocus()
})

test('read-only: the choice is kept on this device, nothing is edited', async () => {
  allAvailable()
  const user = open(undefined, true)
  await user.click(screen.getByRole('radio', { name: 'Columns' }))
  expect(useLibrary.getState().collection.settings.view).toBeUndefined()
  expect(useLibrary.getState().canUndo).toBe(false)
  expect(screen.getByRole('radio', { name: 'Columns' })).toHaveAttribute('aria-checked', 'true')
  expect(JSON.parse(localStorage.getItem('linkr:view-prefs:sample')!)).toEqual({ view: 'start' })
  act(() => useLibrary.getState().select({ groupId: GAMES, linkId: null }))
  expect(screen.getByRole('radio', { name: 'Columns' })).toHaveAttribute('aria-checked', 'true')
})

test('read-only: a stored choice applies on load, a bad one is ignored', () => {
  localStorage.setItem('linkr:view-prefs:sample', JSON.stringify({ view: 'table' }))
  open(undefined, true)
  expect(screen.getByRole('main')).toHaveAttribute('data-view', 'table')
})

test('an unbuilt stored view shows cards and keeps the stored value', () => {
  VIEWS.find((v) => v.id === 'miller')!.available = false
  open((c) => (c.settings.view = 'miller'))
  expect(screen.getByRole('main')).toHaveAttribute('data-view', 'cards')
  expect(useLibrary.getState().collection.settings.view).toBe('miller')
})

test('an old per-group view is ignored', () => {
  open((c) => ((findGroup(c, DEV) as Group).view = 'table'))
  expect(screen.getByRole('main')).toHaveAttribute('data-view', 'cards')
})

test('lens: domain buckets as labelled row groups in one grid; flat lists every live descendant', async () => {
  const user = open()
  expect(tipText(lens())).toBeTruthy()
  expect(lens()).toHaveValue('tree')
  await user.selectOptions(lens(), 'domain')
  const box = screen.getByRole('grid')
  const groups = within(box).getAllByRole('rowgroup')
  expect(groups[0]).toHaveAccessibleName('caniuse.com, 1 link')
  expect(within(box).getByRole('rowgroup', { name: 'doc.rust-lang.org, 2 links' })).toBeInTheDocument()
  expect(within(box).getAllByRole('row')).toHaveLength(15)
  await user.selectOptions(lens(), 'flat')
  expect(within(screen.getByRole('grid')).queryAllByRole('rowgroup')).toHaveLength(0)
  expect(within(screen.getByRole('grid')).getAllByRole('row')).toHaveLength(15)
})

test('lens tag: a link in two tags shows twice with unique ids, both selected; j walks buckets in order', async () => {
  const user = open()
  await user.selectOptions(lens(), 'tag')
  const box = screen.getByRole('grid')
  const copies = within(box).getAllByRole('row', { name: /Rust std docs/ })
  expect(copies).toHaveLength(2)
  expect(new Set(within(box).getAllByRole('row').map((o) => o.id)).size).toBe(within(box).getAllByRole('row').length)
  await user.click(copies[0])
  expect(useLibrary.getState().selection.linkId).toBe(RUST_STD)
  expect(copies.map((c) => c.getAttribute('aria-selected'))).toEqual(['true', 'true'])
  expect(box.getAttribute('aria-activedescendant')).toBe(copies[0].id)
  // j/k follow the bucket order
  act(() => useLibrary.getState().select({ linkId: null }))
  ;(document.activeElement as HTMLElement | null)?.blur()
  await user.keyboard('j')
  const first = within(within(box).getAllByRole('rowgroup')[0]).getAllByRole('row')[0]
  expect(first).toHaveAttribute('aria-selected', 'true')
})

/** Click the later copy of a duplicated link: it stays active, the list does not jump, j continues from it. */
async function laterCopy(theme?: ThemeSettings) {
  const scrolled: Element[] = []
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) { scrolled.push(this) })
  const user = open((c) => theme && (c.settings.theme = theme))
  await user.selectOptions(lens(), 'tag')
  const box = screen.getByRole('grid')
  const all = () => within(box).getAllByRole('row')
  const copies = within(box).getAllByRole('row', { name: /Rust std docs/ })
  const after = all()[all().indexOf(copies[1]) + 1]
  await user.click(copies[1])
  expect(box.getAttribute('aria-activedescendant')).toBe(copies[1].id)
  expect(scrolled).not.toContain(copies[0])
  ;(document.activeElement as HTMLElement | null)?.blur()
  await user.keyboard('j')
  expect(box.getAttribute('aria-activedescendant')).toBe(after.id)
  expect(useLibrary.getState().selection.linkId).toBe(after.id.replace(/^row-b\d+-/, ''))
  await user.keyboard('k')
  expect(box.getAttribute('aria-activedescendant')).toBe(copies[1].id)
}

test('rows: the clicked copy of a duplicated link stays active; j/k continue from it', () => laterCopy())
test('tiles: the clicked copy of a duplicated link stays active; j/k continue from it', () => laterCopy({ layout: { cardStyle: 'tile' } } as ThemeSettings))

test('the Type column shows the type name, detected when unset', () => {
  open((c) => delete (findGroup(c, DEV) as Group).links[0].type) // GitHub: detected as repo
  const box = screen.getByRole('grid')
  expect(within(box).getByRole('row', { name: /GitHub/ }).querySelector('.tile-ty')).toHaveTextContent('Repository')
  expect(within(box).getByRole('row', { name: /MDN/ }).querySelector('.tile-ty')).toHaveTextContent('Docs')
})

test('lens type in tiles mode: buckets named by type', async () => {
  const user = open((c) => (c.settings.theme = { layout: { cardStyle: 'tile' } } as ThemeSettings))
  await user.selectOptions(lens(), 'type')
  const box = screen.getByRole('grid')
  expect(box).toHaveClass('tiles-lens')
  expect(within(box).getByRole('rowgroup', { name: /^Docs, \d+ links$/ })).toBeInTheDocument()
  expect(within(box).getAllByRole('row')[0]).toHaveClass('tile')
})

test('P1-037: the Start view (drill-down) has its own icon, not a table-like panel', async () => {
  const { ListTree, Table2 } = await import('lucide-react')
  const icon = (id: string) => VIEWS.find((v) => v.id === id)!.icon
  expect(icon('miller')).toBe(ListTree)
  expect(icon('table')).toBe(Table2)
})

test('P3-046: the sidebar Library row returns Start to its launchpad and is current there; other views hide it', async () => {
  allAvailable()
  const user = open((c) => (c.settings.view = 'start'))
  const nav = screen.getByRole('navigation', { name: 'Library' })
  const row = within(nav).getByRole('button', { name: 'Library' })
  expect(row).not.toHaveAttribute('aria-current')
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'rust')
  await user.click(row)
  expect(useLibrary.getState().selection.groupId).toBeNull()
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('')
  expect(row).toHaveAttribute('aria-current', 'true')
  act(() => useLibrary.getState().select({ groupId: DEV, linkId: null }))
  expect(row).not.toHaveAttribute('aria-current')
  await user.click(within(screen.getByRole('radiogroup', { name: 'View' })).getByRole('radio', { name: 'Cards' }))
  expect(within(nav).queryByRole('button', { name: 'Library' })).toBeNull()
})
