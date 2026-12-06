import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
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
afterEach(() => VIEWS.forEach((v, i) => (v.available = built[i])))
const allAvailable = () => VIEWS.forEach((v) => (v.available = true))

test('the switcher is hidden while only one view is built', () => {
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
  // j/k follow the bucket order, each link once
  act(() => useLibrary.getState().select({ linkId: null }))
  ;(document.activeElement as HTMLElement | null)?.blur()
  await user.keyboard('j')
  const first = within(within(box).getAllByRole('group')[0]).getAllByRole('option')[0]
  expect(first).toHaveAttribute('aria-selected', 'true')
})

test('lens type in tiles mode: buckets named by type', async () => {
  const user = open((c) => (c.settings.theme = { layout: { cardStyle: 'tile' } } as ThemeSettings))
  await user.selectOptions(lens(), 'type')
  const box = screen.getByRole('listbox')
  expect(box).toHaveClass('tiles-lens')
  expect(within(box).getByRole('group', { name: /^Docs, \d+ links$/ })).toBeInTheDocument()
  expect(within(box).getAllByRole('option')[0]).toHaveClass('tile')
})
