import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { collectLinks, findGroup } from '../../model/tree'
import type { Group } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { writeThemeCache } from '../../theme/cache'
import type { ThemeSlots } from '../../theme/types'
import { bootTheme } from '../../theme/useTheme'
import { DIGITS, GridNumeral } from './GridNumeral'
import { GroupHeader } from './GroupHeader'
import { Shell } from '../Shell'
import { tipText } from '../tooltip/testkit'

const dev = SAMPLE.groups.flatMap((g) => [g, ...g.groups]).find((g) => g.name === 'Dev')!
const rust = dev.groups.find((g) => g.name === 'Rust')!
const total = collectLinks(dev, true).length
const own = collectLinks(dev, false).length

function boot(header: ThemeSlots['header']) {
  writeThemeCache({ settings: { slots: { header } }, device: null })
  act(() => bootTheme())
}

function show(group: Group | null = findGroup(useLibrary.getState().collection, dev.id)!, title = 'Dev') {
  const onSelectGroup = vi.fn()
  const links = group ? collectLinks(group, false) : []
  render(<GroupHeader group={group} title={title} links={links} onOpenAll={vi.fn()} onAdd={vi.fn()} onSelectGroup={onSelectGroup} />)
  return onSelectGroup
}

beforeEach(() => {
  localStorage.clear()
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
})

test('plain: h1 and own link count', () => {
  boot('plain')
  show()
  expect(screen.getByRole('heading', { level: 1, name: 'Dev' })).toBeInTheDocument()
  expect(screen.getByRole('status').textContent).toBe(`${own} links here · ${total - own} in subgroups`) // whole, even while the flap board plays
})

test('monumental-count: own count, subgroup caption and subgroup chips', async () => {
  boot('monumental-count')
  const onSelectGroup = show()
  expect(document.querySelector('.gh-count')).toHaveTextContent(new RegExp(`^${own}$`))
  expect(screen.getByText(`LINKS HERE · ${total - own} IN SUBGROUPS`)).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent(`${own} links here · ${total - own} in subgroups`)
  const chip = screen.getByRole('button', { name: /^Rust/ })
  expect(tipText(chip)).toEqual('Open Rust: 2 links') // I3: the chip counts Rust's own links, like the sidebar
  await userEvent.click(chip)
  expect(onSelectGroup).toHaveBeenCalledWith(rust.id)
})

test('sign-band: channels are buttons', async () => {
  boot('sign-band')
  const onSelectGroup = show()
  expect(document.querySelector('.sign-band')).toBeInTheDocument()
  const ch = screen.getByRole('button', { name: /Rust/ })
  expect(tipText(ch)).toEqual('Open Rust: 2 links')
  await userEvent.click(ch)
  expect(onSelectGroup).toHaveBeenCalledWith(rust.id)
})

test('sign-band: the arrow is bound to the title\'s last word, so it follows a wrapped title', () => {
  boot('sign-band')
  show(findGroup(useLibrary.getState().collection, dev.id)!, 'Projekt 7.4.3 Café quarterly planning archive')
  const h1 = screen.getByRole('heading', { level: 1, name: 'Projekt 7.4.3 Café quarterly planning archive' })
  const last = h1.querySelector('.gh-last')!
  expect(last).toHaveTextContent(/^archive$/)
  expect(last.querySelector('svg.gh-arrow')).not.toBeNull()
  // the clamp box (-webkit-box) blockifies its children: one inline run keeps text and arrow on one line
  expect(h1.children).toHaveLength(1)
  expect(h1.firstElementChild).toHaveClass('gh-run')
  expect(h1.firstElementChild).toContainElement(last as HTMLElement)
  expect(h1).toHaveAttribute('title', 'Projekt 7.4.3 Café quarterly planning archive')
})

test('header-plane: grid numeral of the own count, the rest "in subgroups"', () => {
  boot('header-plane')
  show()
  expect(screen.getByRole('img', { name: String(own) })).toBeInTheDocument()
  expect(screen.getByText('links in this group')).toBeInTheDocument()
  expect(screen.getByText(`${total - own} in subgroups`)).toBeInTheDocument()
})

test('R1: every header style counts the same own links; Open all names the whole branch', () => {
  for (const h of ['plain', 'monumental-count', 'sign-band', 'header-plane'] as const) {
    boot(h)
    const { unmount } = render(<GroupHeader group={dev} title="Dev" links={collectLinks(dev, false)} onOpenAll={vi.fn()} onSelectGroup={vi.fn()} />)
    const status = screen.getByRole('status')
    if (h === 'header-plane') expect(within(status).getByRole('img', { name: String(own) })).toBeInTheDocument()
    else expect(h === 'monumental-count' ? status.querySelector('.sr-only') : status).toHaveTextContent(new RegExp(`^${own} links`))
    if (h === 'sign-band') expect(status).toHaveTextContent(`${own} links here · ${total - own} in subgroups`)
    const open = screen.getByRole('button', { name: `Open all ${total}` })
    expect(tipText(open)).toContain(`Open all ${total} links (including subgroups) in tabs`)
    unmount()
  }
})

test('R1: under a lens the header counts what is listed, no subgroup chips; the split reads "N here · M in subgroups" (P2-009)', () => {
  for (const h of ['monumental-count', 'sign-band', 'header-plane', 'plain'] as const) {
    boot(h)
    const { unmount } = render(<GroupHeader group={dev} title="Dev" links={collectLinks(dev, true)} lensed onOpenAll={vi.fn()} onSelectGroup={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /^Rust/ })).toBeNull()
    expect(screen.getByRole('status')).not.toHaveTextContent(/BELOW/i)
    expect(screen.getByRole('status')).toHaveTextContent(`${own} here · ${total - own} in subgroups`)
    unmount()
  }
})

const many: Group = { ...dev, groups: [], links: Array.from({ length: 10000 }, (_, i) => ({ id: `l${i}`, title: `L${i}`, url: `https://e.com/${i}`, added: '2026-01-01T00:00:00Z', updated: '2026-01-01T00:00:00Z' })) }
test('008: counts in the thousands are grouped everywhere', () => {
  boot('sign-band')
  render(<GroupHeader group={many} title="Big" links={collectLinks(many, false)} onOpenAll={vi.fn()} onSelectGroup={vi.fn()} />)
  expect(screen.getByRole('status')).toHaveTextContent('10,000 links')
  expect(screen.getByRole('button', { name: 'Open all 10,000' })).toBeInTheDocument()
})

test('P2-008: the monumental count and the grid numeral are locale-grouped too ("10,000")', () => {
  boot('monumental-count')
  const { unmount } = render(<GroupHeader group={many} title="Big" links={collectLinks(many, false)} onOpenAll={vi.fn()} onSelectGroup={vi.fn()} />)
  expect(document.querySelector('.gh-count')).toHaveTextContent(/^10,000$/)
  unmount()
  boot('header-plane')
  render(<GroupHeader group={many} title="Big" links={collectLinks(many, false)} onOpenAll={vi.fn()} onSelectGroup={vi.fn()} />)
  const gn = screen.getByRole('img', { name: '10,000' })
  expect(gn).toHaveAttribute('data-digits', '5')
  expect(gn.querySelectorAll('.gn-sep')).toHaveLength(1)
})

test('P2-013: the sign band marks the library root with the library icon, not a magnifier', () => {
  boot('sign-band')
  render(<GroupHeader group={null} kind="library" title="Library" links={[]} onOpenAll={vi.fn()} onSelectGroup={vi.fn()} />)
  expect(document.querySelector('.gh-sq .lucide-library')).toBeInTheDocument()
  expect(document.querySelector('.gh-sq .lucide-search')).toBeNull()
})

test('043: the header-plane label names the library at the root, matches in a search', () => {
  boot('header-plane')
  const { unmount } = render(<GroupHeader group={null} kind="library" title="Library" links={[]} onOpenAll={vi.fn()} onSelectGroup={vi.fn()} />)
  expect(screen.getByText('links in this library')).toBeInTheDocument()
  unmount()
  render(<GroupHeader group={null} kind="search" title="Search: x" links={[]} total={2} onOpenAll={vi.fn()} onSelectGroup={vi.fn()} />)
  expect(screen.getByText('matching links')).toBeInTheDocument()
  expect(document.querySelector('.mh')).toHaveAttribute('data-kind', 'search')
})

test('R14: a group with its own look shows a "Custom look" chip that opens it', async () => {
  boot('plain')
  const onEditLook = vi.fn()
  const looked: Group = { ...dev, theme: { accent: '#1F3FFF' } }
  render(<GroupHeader group={looked} title="Dev" links={collectLinks(looked, false)} onOpenAll={vi.fn()} onSelectGroup={vi.fn()} onEditLook={onEditLook} />)
  await userEvent.click(screen.getByRole('button', { name: 'Custom look' }))
  expect(onEditLook).toHaveBeenCalled()
})

test('R14: no chip without an override', () => {
  boot('plain')
  show()
  expect(screen.queryByText('Custom look')).toBeNull()
})

test('every variant renders a search / smart header without a group', () => {
  for (const h of ['plain', 'monumental-count', 'sign-band', 'header-plane'] as const) {
    boot(h)
    const { unmount } = render(<GroupHeader group={null} title="Dev links" links={[]} total={7} onOpenAll={vi.fn()} onSelectGroup={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Dev links' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Rust/ })).toBeNull()
    const status = screen.getByRole('status')
    // header-plane says the count with its numeral (role img), the others in text
    if (h === 'header-plane') expect(within(status).getByRole('img', { name: '7' })).toBeInTheDocument()
    else expect(status).toHaveTextContent('7 links')
    unmount()
  }
})

test('GridNumeral lights the digit masks', () => {
  const { container, rerender } = render(<GridNumeral value={13} />)
  expect(screen.getByRole('img', { name: '13' })).toBeInTheDocument()
  expect(container.querySelectorAll('[data-on]')).toHaveLength(19)
  rerender(<GridNumeral value={0} />)
  expect(container.querySelectorAll('[data-on]')).toHaveLength(12)
  expect(Object.keys(DIGITS)).toHaveLength(10)
  for (const m of Object.values(DIGITS)) expect(m).toMatch(/^[01]{15}$/)
})

test('the footer counts subgroup links too, matching the header total', () => {
  boot('monumental-count')
  act(() => useLibrary.getState().select({ groupId: dev.id, linkId: null }))
  render(<Shell />)
  expect(document.querySelector('.ft')).toHaveTextContent(`${own} links here · ${total - own} in subgroups`)
})
