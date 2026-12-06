import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { normalizeThemeSettings } from '../../theme/normalize'
import type { ThemeId } from '../../theme/types'
import { Shell } from '../Shell'
import { relative } from './StatsCard'

const detail = () => screen.getByRole('complementary', { name: 'Link detail' })
const card = () => within(detail()).queryByRole('region', { name: 'Library stats' })

beforeEach(() => {
  localStorage.clear()
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
  act(() => useLibrary.getState().select({ groupId: null, linkId: null }))
})
afterEach(() => window.history.replaceState(null, '', '/'))

test.each<ThemeId>(['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow'])('%s: card shows when no link is selected', (id) => {
  window.history.replaceState(null, '', `/?theme=${id}`)
  render(<Shell />)
  const c = card()!
  expect(c).toBeInTheDocument()
  expect(within(c).getByRole('img', { name: /^Library size, last 12 months:/ })).toBeInTheDocument()
  expect(within(within(c).getByRole('list', { name: 'Links added per month' })).getAllByRole('listitem')).toHaveLength(12)
  expect(within(c).getByRole('list', { name: 'Top tags' })).toBeInTheDocument()
  expect(within(c).getByRole('list', { name: 'Top domains' })).toBeInTheDocument()
})

test('group actions come before the card', () => {
  render(<Shell />)
  const edit = within(detail()).getByRole('button', { name: /Edit group/ })
  expect(edit.compareDocumentPosition(card()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('hidden when the setting is off', () => {
  const c = structuredClone(SAMPLE)
  c.settings.theme = { ...c.settings.theme, slots: { detailPlot: 'none' } }
  act(() => useLibrary.getState().load(c))
  render(<Shell />)
  expect(screen.getByText('No link selected')).toBeInTheDocument()
  expect(card()).toBeNull()
})

test('Last added selects that link', async () => {
  render(<Shell />)
  const last = within(card()!).getByRole('button', { name: /./ })
  const title = last.textContent!
  await userEvent.setup().click(last)
  expect(within(detail()).getByRole('heading', { name: title })).toBeInTheDocument()
  expect(card()).toBeNull()
})

test("normalize maps the legacy 'pulse' plot to the stats card", () => {
  const { theme, issues } = normalizeThemeSettings({ slots: { detailPlot: 'pulse' } })
  expect(theme.slots?.detailPlot).toBe('stats')
  expect(issues).toEqual([])
})

test('relative dates', () => {
  const now = new Date('2026-12-06T12:00:00')
  expect(relative('2026-12-06T01:00:00', now)).toBe('today')
  expect(relative('2026-12-05T23:00:00', now)).toBe('yesterday')
  expect(relative('2026-11-26T10:00:00', now)).toBe('10 days ago')
  expect(relative('2026-06-01T10:00:00', now)).toMatch(/^6 mo/)
  expect(relative('2024-12-01T10:00:00', now)).toMatch(/^2 yr/)
})
