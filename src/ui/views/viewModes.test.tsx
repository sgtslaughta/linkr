import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findGroup } from '../../model/tree'
import type { Collection, Group } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import type { ThemeSettings } from '../../theme/types'
import { VIEWS } from '../../views/registry'
import { Shell } from '../Shell'

const DEV = 'g_00000002'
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
beforeEach(() => localStorage.clear())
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

test('ViewSwitcher: Table in Dev sets Dev.view in one undo step', async () => {
  allAvailable()
  const user = open()
  const sw = screen.getByRole('radiogroup', { name: 'View' })
  expect(within(sw).getByRole('radio', { name: 'Cards' })).toHaveAttribute('aria-checked', 'true')
  await user.click(within(sw).getByRole('radio', { name: 'Table' }))
  expect(dev().view).toBe('table')
  expect(useLibrary.getState().collection.settings.view).toBeUndefined()
  expect(within(sw).getByRole('radio', { name: 'Table' })).toHaveAttribute('aria-checked', 'true')
  act(() => useLibrary.getState().undo())
  expect(dev().view).toBeUndefined()
  expect(useLibrary.getState().canUndo).toBe(false)
})

test('arrow keys move the switcher choice', async () => {
  allAvailable()
  const user = open()
  await user.click(screen.getByRole('radio', { name: 'Cards' }))
  await user.keyboard('{ArrowRight}')
  expect(dev().view).toBe('table')
  expect(screen.getByRole('radio', { name: 'Table' })).toHaveFocus()
})

test('read-only: the choice stays in this session, nothing is edited', async () => {
  allAvailable()
  const user = open(undefined, true)
  await user.click(screen.getByRole('radio', { name: 'Start' }))
  expect(dev().view).toBeUndefined()
  expect(useLibrary.getState().canUndo).toBe(false)
  expect(screen.getByRole('radio', { name: 'Start' })).toHaveAttribute('aria-checked', 'true')
})

test('an unbuilt stored view shows cards and keeps the stored value', () => {
  open((c) => ((findGroup(c, DEV) as Group).view = 'miller'))
  expect(screen.getByRole('main')).toHaveAttribute('data-view', 'cards')
  expect(dev().view).toBe('miller')
})

test('lens: domain buckets as labelled groups in one listbox; flat lists every live descendant', async () => {
  const user = open()
  expect(lens()).toHaveAttribute('title')
  expect(lens()).toHaveValue('tree')
  await user.selectOptions(lens(), 'domain')
  const box = screen.getByRole('listbox')
  const groups = within(box).getAllByRole('group')
  expect(groups[0]).toHaveAccessibleName('caniuse.com, 1 link')
  expect(within(box).getByRole('group', { name: 'doc.rust-lang.org, 2 links' })).toBeInTheDocument()
  expect(within(box).getAllByRole('option')).toHaveLength(15)
  await user.selectOptions(lens(), 'flat')
  expect(within(screen.getByRole('listbox')).queryAllByRole('group')).toHaveLength(0)
  expect(within(screen.getByRole('listbox')).getAllByRole('option')).toHaveLength(15)
})

test('lens tag: a link in two tags shows twice with unique ids, both selected; j walks buckets in order', async () => {
  const user = open()
  await user.selectOptions(lens(), 'tag')
  const box = screen.getByRole('listbox')
  const copies = within(box).getAllByRole('option', { name: /Rust std docs/ })
  expect(copies).toHaveLength(2)
  expect(new Set(within(box).getAllByRole('option').map((o) => o.id)).size).toBe(within(box).getAllByRole('option').length)
  await user.click(copies[0])
  expect(useLibrary.getState().selection.linkId).toBe(RUST_STD)
  expect(copies.map((c) => c.getAttribute('aria-selected'))).toEqual(['true', 'true'])
  expect(box.getAttribute('aria-activedescendant')).toBe(copies[0].id)
  // j/k follow the bucket order
  act(() => useLibrary.getState().select({ linkId: null }))
  ;(document.activeElement as HTMLElement | null)?.blur()
  await user.keyboard('j')
  const first = within(within(box).getAllByRole('group')[0]).getAllByRole('option')[0]
  expect(first).toHaveAttribute('aria-selected', 'true')
})

/** Click the later copy of a duplicated link: it stays active, the list does not jump, j continues from it. */
async function laterCopy(theme?: ThemeSettings) {
  const scrolled: Element[] = []
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) { scrolled.push(this) })
  const user = open((c) => theme && (c.settings.theme = theme))
  await user.selectOptions(lens(), 'tag')
  const box = screen.getByRole('listbox')
  const all = () => within(box).getAllByRole('option')
  const copies = within(box).getAllByRole('option', { name: /Rust std docs/ })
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
  const box = screen.getByRole('listbox')
  expect(within(box).getByRole('option', { name: /GitHub/ }).querySelector('.tile-ty')).toHaveTextContent('Repository')
  expect(within(box).getByRole('option', { name: /MDN/ }).querySelector('.tile-ty')).toHaveTextContent('Docs')
})

test('lens type in tiles mode: buckets named by type', async () => {
  const user = open((c) => (c.settings.theme = { layout: { cardStyle: 'tile' } } as ThemeSettings))
  await user.selectOptions(lens(), 'type')
  const box = screen.getByRole('listbox')
  expect(box).toHaveClass('tiles-lens')
  expect(within(box).getByRole('group', { name: /^Docs, \d+ links$/ })).toBeInTheDocument()
  expect(within(box).getAllByRole('option')[0]).toHaveClass('tile')
})
