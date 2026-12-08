import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { normalizeThemeSettings } from '../../theme/normalize'
import type { ThemeSettings } from '../../theme/types'
import { Shell } from '../Shell'
import { TABLE_ROW_H } from './density'
import { tipText } from '../tooltip/testkit'

const DEV = 'g_00000002'
const RS = 'l_00000002'

function shell(theme: ThemeSettings = {}, view?: 'table') {
  const c = structuredClone(SAMPLE)
  c.settings.theme = theme
  if (view) c.settings.view = view
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: DEV, linkId: null })
  })
  render(<Shell />)
  return userEvent.setup()
}
const layoutOf = () => useLibrary.getState().collection.settings.theme.layout

beforeEach(() => localStorage.clear())
afterEach(() => window.history.replaceState(null, '', '/'))

test('density is one of three levels; old values keep working, unknown ones are dropped', () => {
  for (const d of ['compact', 'comfortable', 'spacious']) expect(normalizeThemeSettings({ layout: { density: d } }).theme.layout?.density).toBe(d)
  const r = normalizeThemeSettings({ layout: { density: 'huge' } })
  expect(r.theme.layout?.density).toBeUndefined()
  expect(r.issues.join()).toMatch(/density/)
})

test("a legacy cardStyle 'list' is read as 'tile', with no issue", () => {
  const r = normalizeThemeSettings({ layout: { cardStyle: 'list' } })
  expect(r.theme.layout?.cardStyle).toBe('tile')
  expect(r.issues).toEqual([])
})

test('the top-bar control is a labelled three-step radiogroup; a click writes one undo step', async () => {
  const user = shell()
  const group = screen.getByRole('radiogroup', { name: 'Density' })
  const radios = within(group).getAllByRole('radio')
  expect(radios.map((r) => r.getAttribute('aria-label'))).toEqual(['Compact', 'Comfortable', 'Spacious'])
  expect(radios[1]).toHaveAttribute('aria-checked', 'true')
  expect(radios.map((r) => r.tabIndex)).toEqual([-1, 0, -1]) // roving: only the checked one is a Tab stop
  radios.forEach((r) => expect(tipText(r)).toBeTruthy())
  await user.click(radios[2])
  expect(layoutOf()?.density).toBe('spacious')
  expect(document.documentElement.dataset.density).toBe('spacious')
  act(() => useLibrary.getState().undo())
  expect(layoutOf()).toBeUndefined()
})

test('arrow keys move and choose the density, like native radios', async () => {
  const user = shell()
  const radio = (n: string) => within(screen.getByRole('radiogroup', { name: 'Density' })).getByRole('radio', { name: n })
  act(() => radio('Comfortable').focus())
  await user.keyboard('{ArrowRight}')
  expect(layoutOf()?.density).toBe('spacious')
  expect(radio('Spacious')).toHaveFocus()
  await user.keyboard('{ArrowRight}') // wraps
  expect(layoutOf()?.density).toBe('compact')
  await user.keyboard('{ArrowLeft}')
  expect(layoutOf()?.density).toBe('spacious')
})

test('read-only: the density radios stay enabled (session only)', () => {
  const c = structuredClone(SAMPLE)
  act(() => useLibrary.getState().load(c, true))
  render(<Shell />)
  within(screen.getByRole('radiogroup', { name: 'Density' })).getAllByRole('radio').forEach((r) => expect(r).not.toBeOff())
})

test('table rows: 28 / 32 / 44px, from one table of heights', () => {
  expect(TABLE_ROW_H).toEqual({ compact: 28, comfortable: 32, spacious: 44 })
  for (const d of ['compact', 'comfortable', 'spacious'] as const) {
    shell({ layout: { density: d } }, 'table')
    expect(screen.getByRole('grid').style.getPropertyValue('--dt-h')).toBe(`${TABLE_ROW_H[d]}px`)
    cleanup()
  }
})

test('spacious table: the description is a muted second line under the title', () => {
  shell({ layout: { density: 'spacious' } }, 'table')
  expect(document.getElementById(`row-${RS}`)!.querySelector('.dt-desc')).toHaveTextContent('Standard library API reference')
})

test('comfortable table: no description line', () => {
  shell({}, 'table')
  expect(document.querySelector('.dt-desc')).toBeNull()
})
