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
  expect(screen.getByRole('status').textContent).toBe(`${own} links`) // whole, even while the flap board plays
})

test('monumental-count: total, caption and subgroup chips', async () => {
  boot('monumental-count')
  const onSelectGroup = show()
  expect(screen.getByText(String(total))).toBeInTheDocument()
  expect(screen.getByText(`LINKS · ${own} HERE · ${total - own} BELOW`)).toBeInTheDocument()
  const chip = screen.getByRole('button', { name: /^Rust/ })
  expect(tipText(chip)).toEqual('Open Rust')
  await userEvent.click(chip)
  expect(onSelectGroup).toHaveBeenCalledWith(rust.id)
})

test('sign-band: channels are buttons', async () => {
  boot('sign-band')
  const onSelectGroup = show()
  expect(document.querySelector('.sign-band')).toBeInTheDocument()
  const ch = screen.getByRole('button', { name: /Rust/ })
  expect(tipText(ch)).toEqual('Open Rust')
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

test('header-plane: grid numeral of the total', () => {
  boot('header-plane')
  show()
  expect(screen.getByRole('img', { name: String(total) })).toBeInTheDocument()
  expect(screen.getByText('links in this group')).toBeInTheDocument()
  expect(screen.getByText(`${dev.groups.length} subgroups`)).toBeInTheDocument()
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
