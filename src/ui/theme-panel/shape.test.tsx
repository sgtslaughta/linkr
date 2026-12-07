import { act, fireEvent, waitFor, within } from '@testing-library/react'
import { del } from 'idb-keyval'
import { beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../../sample'
import { useSources } from '../../storage/connect'
import { useLibrary } from '../../store/library'
import { cardSpan } from '../../theme/apply'
import type { ThemeSettings } from '../../theme/types'
import { openPanel, section } from './testkit'

const theme = () => useLibrary.getState().collection.settings.theme
const useTheme = (t: ThemeSettings) => act(() => useLibrary.getState().edit((d) => void (d.settings.theme = t)))
const span = () => document.documentElement.style.getPropertyValue('--card-span')

beforeEach(async () => {
  localStorage.clear()
  await del('device:theme')
  act(() => {
    useSources.setState({ ready: true, sources: [], activeId: null, sample: false })
    useLibrary.getState().load(structuredClone(SAMPLE))
  })
})

test('cardSpan: the theme default spans 1 track, the slider ends 1 and 3; saved custom widths round down (review M1)', () => {
  expect(cardSpan('168px')).toBe(1)
  expect(cardSpan('120px')).toBe(1)
  expect(cardSpan('220px')).toBe(1)
  expect(cardSpan('300px')).toBe(2)
  expect(cardSpan('244px')).toBe(2)
  expect(cardSpan('320px')).toBe(3)
  expect(cardSpan('auto')).toBe(1)
})

test.each(['index-grid', 'construction-grid'] as const)('P2-036: in %s, Card width sets a 1–3 column span (--card-span)', async (base) => {
  useTheme({ base, mode: 'light' })
  const { user, panel } = await openPanel()
  const shape = await section(user, panel, 'Shape')
  expect(within(shape).getByText('Cards span 1–3 grid columns')).toBeInTheDocument()
  const w = within(shape).getByRole('slider', { name: 'Card width' })
  expect(w).toHaveAttribute('aria-valuetext', '1 column')
  await waitFor(() => expect(span()).toBe('1'))
  fireEvent.input(w, { target: { value: w.getAttribute('max') } })
  expect(span()).toBe('3') // live preview while dragging
  fireEvent.change(w, { target: { value: w.getAttribute('max') } })
  expect(theme().tokens?.cardW).toBe('320px')
  await waitFor(() => expect(span()).toBe('3'))
  expect(within(shape).getByText('3 columns')).toBeInTheDocument()
})

test('P2-036: fluid themes keep Card width in px with the plain hint', async () => {
  useTheme({ base: 'terminal-yellow', mode: 'light' })
  const { user, panel } = await openPanel()
  const shape = await section(user, panel, 'Shape')
  expect(within(shape).getByText('Minimum card width; cards stretch to fill the row')).toBeInTheDocument()
  expect(within(shape).getByRole('slider', { name: 'Card width' })).toHaveAttribute('aria-valuetext', '168px')
})

test('P2-037: Row height reads as a change from the theme rows, never a px number that matches no row', async () => {
  useTheme({ base: 'terminal-yellow', mode: 'light' })
  const { user, panel } = await openPanel()
  const shape = await section(user, panel, 'Shape')
  const row = within(shape).getByRole('slider', { name: 'Row height' })
  const out = () => row.closest('.tp-row')!.querySelector('output')!.textContent
  expect(out()).toBe('0')
  fireEvent.input(row, { target: { value: '72' } })
  expect(out()).toBe('+8')
  expect(document.documentElement.style.getPropertyValue('--row-d')).toBe('8px') // live preview reaches the views
  fireEvent.change(row, { target: { value: '40' } })
  expect(theme().tokens?.rowH).toBe('40px')
  await waitFor(() => expect(out()).toBe('−24'))
  expect(out()).not.toMatch(/px/)
})

test('P2-096/P2-097: a solid background reads in uppercase hex; Library stats card is a select like the other rows', async () => {
  useTheme({ base: 'catalog-number', mode: 'light', background: { kind: 'solid', value: '#dfe8f5' } })
  const { user, panel } = await openPanel()
  const bg = await section(user, panel, 'Background')
  expect(within(bg).getByRole('textbox', { name: 'Background value' })).toHaveValue('#DFE8F5')
  const layout = await section(user, panel, 'Layout')
  expect(within(layout).getByRole('combobox', { name: 'Library stats card' })).toHaveValue('stats')
  expect(within(layout).queryByRole('checkbox', { name: 'Library stats card' })).toBeNull()
})
