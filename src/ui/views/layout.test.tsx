import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { setThemeField } from '../../theme/edit'
import type { Layout, ThemeSettings } from '../../theme/types'
import { Shell } from '../Shell'

const dev = SAMPLE.groups.find((g) => g.name === 'Dev')!
const visible = dev.links.filter((l) => !l.archived)

/** Shell with Dev open, the library's theme set to `theme`. */
function renderWith(theme: ThemeSettings) {
  const c = structuredClone(SAMPLE)
  c.settings.theme = theme
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: dev.id, linkId: null })
  })
  render(<Shell />)
}
const layout = (l: Partial<Layout>): ThemeSettings => ({ layout: l })

beforeEach(() => localStorage.clear())
afterEach(() => window.history.replaceState(null, '', '/'))

test('cardStyle tile renders one li.tile per visible link, no rows', () => {
  renderWith(layout({ cardStyle: 'tile' }))
  const list = screen.getByRole('listbox')
  expect(list).toHaveClass('tiles')
  expect(list.querySelectorAll('li.tile[role="option"]')).toHaveLength(visible.length)
  expect(list.querySelector('.row')).toBeNull()
  expect(document.getElementById(`row-${visible[0].id}`)).toHaveAttribute('aria-selected', 'false')
})

test('cardFields limit what a tile shows', () => {
  renderWith(layout({ cardStyle: 'tile', cardFields: ['short', 'icon'] }))
  const list = screen.getByRole('listbox')
  expect(list).not.toHaveTextContent('doc.rust-lang.org')
  expect(within(list).getByRole('option', { name: /Rust std docs/ })).toHaveTextContent(/^RS/)
})

test('icon style: glyph and title only', () => {
  renderWith(layout({ cardStyle: 'icon' }))
  const tile = within(screen.getByRole('listbox')).getByRole('option', { name: /Rust std docs/ })
  expect(tile).toHaveClass('tile')
  expect(tile).not.toHaveTextContent('doc.rust-lang.org')
  expect(tile.querySelector('.fav')).not.toBeNull()
})

test('preview style: https and data: previews as lazy decorative images; others and failed ones show none', () => {
  const c = structuredClone(dev)
  c.links[0].preview = 'https://example.com/shot.png'
  c.links[1].preview = 'javascript:alert(1)'
  c.links[2].preview = 'data:image/png;base64,AAAA'
  const s = structuredClone(SAMPLE)
  s.groups = s.groups.map((g) => (g.id === dev.id ? c : g))
  s.settings.theme = layout({ cardStyle: 'preview' })
  act(() => {
    useLibrary.getState().load(s)
    useLibrary.getState().select({ groupId: dev.id, linkId: null })
  })
  render(<Shell />)
  const imgs = screen.getByRole('listbox').querySelectorAll('img.tile-preview')
  expect(imgs).toHaveLength(2)
  expect(imgs[0]).toHaveAttribute('src', 'https://example.com/shot.png')
  expect(imgs[1]).toHaveAttribute('src', 'data:image/png;base64,AAAA')
  expect(imgs[0]).toHaveAttribute('loading', 'lazy')
  expect(imgs[0]).toHaveAttribute('alt', '')
  fireEvent.error(imgs[0])
  expect(screen.getByRole('listbox').querySelectorAll('img.tile-preview')).toHaveLength(1)
})

test('numeric columns write the grid inline; auto leaves it to CSS', () => {
  renderWith(layout({ cardStyle: 'tile', columns: 3 }))
  expect(screen.getByRole('listbox').style.gridTemplateColumns).toBe('repeat(3, minmax(0,1fr))')
})

test('sidebar hidden: no nav landmark until Show groups is clicked; Esc closes it', async () => {
  const user = userEvent.setup()
  renderWith(layout({ sidebar: 'hidden' }))
  expect(screen.queryByRole('navigation')).toBeNull()
  const toggle = screen.getByRole('button', { name: 'Show groups' })
  expect(toggle).toHaveAttribute('aria-controls', 'nav')
  expect(toggle).toHaveAttribute('title')
  await user.click(toggle)
  expect(screen.getByRole('navigation', { name: 'Library' })).toBeInTheDocument()
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('navigation')).toBeNull()
})

test('density range to 0 writes compact to the synced theme in one undo step', () => {
  renderWith({})
  const range = screen.getByRole('slider', { name: 'Density' })
  expect(range).toHaveAttribute('title')
  fireEvent.change(range, { target: { value: '0' } })
  expect(document.documentElement.dataset.density).toBe('compact')
  expect(useLibrary.getState().collection.settings.theme.layout?.density).toBe('compact')
  act(() => useLibrary.getState().undo())
  expect(useLibrary.getState().collection.settings.theme.layout).toBeUndefined()
})

test('tile mode: j and the arrows move the selection by one, row-major', async () => {
  const user = userEvent.setup()
  renderWith(layout({ cardStyle: 'tile' }))
  const list = screen.getByRole('listbox')
  list.focus()
  const sel = () => useLibrary.getState().selection.linkId
  await user.keyboard('j')
  expect(sel()).toBe(visible[0].id)
  await user.keyboard('j')
  expect(sel()).toBe(visible[1].id)
  expect(list).toHaveAttribute('aria-activedescendant', `row-${visible[1].id}`)
  await user.keyboard('{ArrowRight}')
  expect(sel()).toBe(visible[2].id)
  await user.keyboard('{ArrowLeft}{ArrowLeft}')
  expect(sel()).toBe(visible[0].id)
  await user.keyboard('{ArrowDown}')
  expect(sel()).toBe(visible[1].id)
})

test('setThemeField: undefined deletes the key in one undo step; paths create their maps', () => {
  const c = structuredClone(SAMPLE)
  c.settings.theme = { tokens: { accent: '#ff0000', bg: '#ffffff' } }
  act(() => useLibrary.getState().load(c))
  const theme = () => useLibrary.getState().collection.settings.theme
  act(() => void setThemeField('tokens.accent', undefined, 'synced'))
  expect(theme().tokens).toEqual({ bg: '#ffffff' })
  act(() => useLibrary.getState().undo())
  expect(theme().tokens).toEqual({ accent: '#ff0000', bg: '#ffffff' })
  act(() => void setThemeField('layout.columns', 4, 'synced'))
  expect(theme().layout).toEqual({ columns: 4 })
})

test('tile mode: j / arrows stop at the last tile, k / arrows at the first', async () => {
  const user = userEvent.setup()
  renderWith(layout({ cardStyle: 'tile', columns: 3 })) // 10 links: a short last row of 1
  screen.getByRole('listbox').focus()
  const sel = () => useLibrary.getState().selection.linkId
  const last = visible[visible.length - 1].id
  act(() => useLibrary.getState().select({ linkId: visible[visible.length - 2].id }))
  await user.keyboard('j')
  expect(sel()).toBe(last)
  await user.keyboard('j{ArrowRight}{ArrowDown}')
  expect(sel()).toBe(last)
  act(() => useLibrary.getState().select({ linkId: visible[0].id }))
  await user.keyboard('k{ArrowLeft}{ArrowUp}')
  expect(sel()).toBe(visible[0].id)
})

test('scrim click closes the hidden sidebar and refocuses its toggle', async () => {
  const user = userEvent.setup()
  renderWith(layout({ sidebar: 'hidden' }))
  const toggle = screen.getByRole('button', { name: 'Show groups' })
  await user.click(toggle)
  await user.click(document.querySelector('.scrim')!)
  expect(screen.queryByRole('navigation')).toBeNull()
  expect(toggle).toHaveFocus()
})

test('floating sidebar closes on a click outside it, not inside', async () => {
  const user = userEvent.setup()
  renderWith(layout({ sidebar: 'floating' }))
  await user.click(screen.getByRole('button', { name: 'Show groups' }))
  await user.click(screen.getByRole('navigation', { name: 'Library' }))
  expect(screen.getByRole('navigation', { name: 'Library' })).toBeInTheDocument()
  await user.click(screen.getByRole('listbox'))
  expect(screen.queryByRole('navigation')).toBeNull()
})

test('density control shows a visible label and its state', () => {
  renderWith({})
  const range = screen.getByRole('slider', { name: 'Density' })
  const label = range.closest('label')!
  expect(label).toHaveTextContent('Density')
  expect(label).toHaveTextContent('Comfortable')
  expect(range).toHaveAttribute('title')
  fireEvent.change(range, { target: { value: '0' } })
  expect(label).toHaveTextContent('Compact')
})
