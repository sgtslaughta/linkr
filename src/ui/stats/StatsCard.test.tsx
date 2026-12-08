import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { emptyCollection, type Collection, type Group, type Link } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { normalizeThemeSettings } from '../../theme/normalize'
import type { ThemeId } from '../../theme/types'
import { Shell } from '../Shell'
import { relative } from './StatsCard'
import { search } from '../../search/engine'

/** Library-wide stats show at the root: the Start view with nothing chosen (Cards always shows a group). */
const atRoot = (c: Collection): Collection => ({ ...c, settings: { ...c.settings, view: 'start' } })
const detail = () => screen.getByRole('complementary', { name: 'Link detail' })
const card = () => within(detail()).queryByRole('region', { name: 'Library stats' })

beforeEach(() => {
  localStorage.clear()
  act(() => useLibrary.getState().load(atRoot(structuredClone(SAMPLE))))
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

test('empty library: the figure and one line, no chart or cells', () => {
  act(() => useLibrary.getState().load(emptyCollection()))
  render(<Shell />)
  const c = card()!
  expect(c).toHaveTextContent(/^Library0linksStats appear here once you add links\.$/)
  expect(within(c).queryByRole('img')).toBeNull()
})

test('delta chip: added this month as a count, last month in the title', () => {
  const c = structuredClone(SAMPLE)
  const now = new Date().toISOString()
  c.groups[0].links.slice(0, 2).forEach((l) => { l.added = now })
  act(() => useLibrary.getState().load(atRoot(c)))
  render(<Shell />)
  const chip = within(card()!).getByText(/this month/).closest('.st-delta')!
  expect(chip).toHaveTextContent('+2 this month')
  expect(chip.getAttribute('title')).toMatch(/^vs \d+ in \w+$/)
})

test('no chip when nothing was added this month', () => {
  render(<Shell />)
  expect(within(card()!).queryByText(/this month/)).toBeNull()
})

test('no group actions in the empty pane', () => {
  render(<Shell />)
  expect(within(detail()).queryByRole('button', { name: /group/i })).toBeNull()
  expect(within(detail()).queryByRole('button', { name: /Move/ })).toBeNull()
})

test('hidden when the setting is off', () => {
  const c = structuredClone(SAMPLE)
  c.settings.theme = { ...c.settings.theme, slots: { detailPlot: 'none' } }
  act(() => useLibrary.getState().load(atRoot(c)))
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

const linksOf = (g: Group): Link[] => [...g.links, ...g.groups.flatMap(linksOf)]
const cell = (c: HTMLElement, k: string) => within(c).getByText(k, { selector: 'dt' }).nextElementSibling

test('R5: with a group shown, the card is titled by the group and counts only it', () => {
  const dev = SAMPLE.groups.find((g) => g.name === 'Dev')!
  act(() => useLibrary.getState().select({ groupId: dev.id, linkId: null }))
  render(<Shell />)
  const c = within(detail()).getByRole('region', { name: 'Dev stats' })
  expect(c).toHaveTextContent('Links added · Dev')
  // I1 (R1): the group's own links, like the header and sidebar; its subgroups' links on the secondary line
  const own = dev.links.filter((l) => !l.archived).length
  const nested = linksOf(dev).filter((l) => !l.archived).length - own
  expect(c.querySelector('.st-big')).toHaveTextContent(new RegExp(`^${own}$`))
  expect(c.querySelector('.st-unit')).toHaveTextContent(`links here · ${nested} in subgroups`)
  expect(cell(c, 'Subgroups')).toHaveTextContent(String(dev.groups.length))
  expect(cell(c, 'Nested')).toHaveTextContent(String(nested))
  expect(within(c).queryByText('Trash', { selector: 'dt' })).toBeNull()
})

test('R2: the demo has no group named Pinned; the Pinned stat counts pinned links', () => {
  expect(SAMPLE.groups.map((g) => g.name)).not.toContain('Pinned')
  render(<Shell />)
  const pinned = SAMPLE.groups.flatMap(linksOf).filter((l) => l.pinned && !l.archived).length
  expect(cell(card()!, 'Pinned')).toHaveTextContent(String(pinned))
})

test('R5: Cards with no group chosen shows the first group, and the stats follow it', () => {
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
  render(<Shell />)
  expect(within(detail()).getByRole('region', { name: `${SAMPLE.groups[0].name} stats` })).toBeInTheDocument()
})

test('I2: during a tag search the stats are the library\'s, not the last group\'s', async () => {
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
  render(<Shell />)
  expect(within(detail()).getByRole('region', { name: `${SAMPLE.groups[0].name} stats` })).toBeInTheDocument()
  await userEvent.setup().click(screen.getByRole('button', { name: /^Tag dev\/rust,/ }))
  expect(await within(detail()).findByRole('region', { name: 'Library stats' })).toHaveTextContent(/^Library/)
})

test('R2: the Pinned stat runs an is:pinned search (in the group shown); at 0 it is plain text', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  expect(within(card()!).queryByRole('button', { name: /pinned/ })).toBeNull()
  act(() => useLibrary.getState().edit((d) => void (d.groups[1].links[0].pinned = true)))
  await user.click(within(card()!).getByRole('button', { name: 'Search the 1 pinned link' }))
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('is:pinned')
})

test('review I5: in a group the figure and its search agree: this group by id, not its subgroups or a same-named group', async () => {
  const user = userEvent.setup()
  const c = structuredClone(SAMPLE)
  const dev = c.groups.find((g) => g.id === 'g_00000002')!
  dev.name = 'Dev "tools"' // a quote in the name can't break the query
  dev.links[0].pinned = true
  dev.groups[0].links[0].pinned = true // a subgroup's pinned link: not in the figure, so not in the search
  c.groups.push({ ...dev, id: 'g_twin', groups: [], links: [{ ...dev.links[1], id: 'l_twin', pinned: true }] })
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: 'g_00000002', linkId: null })
  })
  render(<Shell />)
  const stats = within(detail()).getByRole('region', { name: 'Dev "tools" stats' })
  await user.click(within(stats).getByRole('button', { name: 'Search the 1 pinned link' }))
  const q = 'is:pinned in:#g_00000002'
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue(q)
  expect(search(useLibrary.getState().collection, q, new Date()).hits.map((h) => h.link.id)).toEqual([dev.links[0].id])
})
