import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { collectLinks, findGroup } from '../../model/tree'
import type { Group } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { writeThemeCache } from '../../theme/cache'
import { normalizeThemeSettings } from '../../theme/normalize'
import { resolveTheme } from '../../theme/resolve'
import type { ThemeId } from '../../theme/types'
import { bootTheme } from '../../theme/useTheme'
import { GroupHeader } from './GroupHeader'
import { RAPID_MS, motionKey } from './TitleMotion'

const dev = () => findGroup(useLibrary.getState().collection, SAMPLE.groups.find((g) => g.name === 'Dev')!.id)!
// headers count a group's own links (R1); the subgroups' are a separate "in subgroups" note
const total = () => collectLinks(dev(), false).length

function boot(base: ThemeId) {
  writeThemeCache({ settings: { base }, device: null })
  act(() => bootTheme())
}
const header = (g: Group) => <GroupHeader group={g} title={g.name} links={collectLinks(g, false)} onOpenAll={vi.fn()} onSelectGroup={vi.fn()} />

beforeEach(() => {
  localStorage.clear()
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('title motion per theme', () => {
  test('Catalog Number plays flap: the real title and count are the text and names from frame 0, the board aria-hidden', () => {
    boot('catalog-number')
    const g = dev()
    const { container } = render(header(g))
    expect(document.documentElement.dataset.titleMotion).toBe('flap')
    expect(container.querySelector('.mh')).toHaveClass('tm-play')
    const h1 = screen.getByRole('heading', { level: 1, name: 'Dev' })
    expect(h1).toHaveTextContent(/^Dev$/)
    expect(h1.querySelector('.flap')).toHaveAttribute('aria-hidden', 'true')
    expect(h1.querySelectorAll('.flap-t')).toHaveLength(3)
    const n = collectLinks(g, false).length
    expect(screen.getByRole('status').textContent).toBe(`${n} links here · ${collectLinks(g, true).length - n} in subgroups`)
    // every tile ends on its own character
    for (const t of h1.querySelectorAll('.flap-t')) {
      const last = t.querySelector('.flap-last')
      expect(last).toHaveAttribute('data-g', t.getAttribute('data-c'))
    }
  })
  test('flap count: digits flip from the previous count only when every number on the way is 2+; else it rises in', () => {
    vi.useFakeTimers()
    boot('catalog-number')
    const g = dev()
    const live = collectLinks(g, false)
    const { rerender } = render(header(g))
    const sw = (x: Group) => (vi.advanceTimersByTime(RAPID_MS + 50), rerender(header(x)))
    sw({ ...g, id: 'twin', name: 'Twin' }) // same count: nothing flips
    expect(document.querySelectorAll('.flap-n .flap-l')).toHaveLength(0)
    sw({ ...g, id: 'b', name: 'B', links: live.slice(0, 3) }) // 10 → 3 would pass 0 and 1 ("1 links")
    expect(document.querySelector('.flap-n .flap')).toBeNull()
    expect(document.querySelector('.flap-n .flap-rise')).toHaveTextContent(/^3$/)
    expect(screen.getByRole('status').textContent).toBe('3 links here · 5 in subgroups')
    sw({ ...g, id: 'c', name: 'C', links: live.slice(0, 9) }) // 3 → 7 → 8 → 9
    const tiles = [...document.querySelectorAll('.flap-n .flap-t')]
    expect(tiles.map((t) => t.getAttribute('data-c'))).toEqual(['9'])
    expect([...tiles[0].querySelectorAll('.flap-l')].map((l) => l.getAttribute('data-g'))).toEqual(['3', '7', '8', '9'])
    expect(screen.getByRole('status').textContent).toBe('9 links here · 5 in subgroups')
  })
  test('flap: a switch within RAPID_MS lands still, no board; reduced motion: no board', () => {
    vi.useFakeTimers()
    boot('catalog-number')
    const { rerender } = render(header(dev()))
    vi.advanceTimersByTime(RAPID_MS + 50)
    rerender(header(dev().groups[0]))
    expect(document.querySelector('.flap')).not.toBeNull()
    vi.advanceTimersByTime(100)
    rerender(header(dev()))
    expect(document.querySelector('.tm-play, .flap')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Dev' })).toHaveTextContent(/^Dev$/)
  })
  test('flap: reduced motion draws no board', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
    boot('catalog-number')
    render(header(dev()))
    expect(document.querySelector('.tm-play, .flap')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Dev' })).toHaveTextContent(/^Dev$/)
  })
  test.each([
    ['index-grid', 'rise', '.od'],
    ['construction-grid', 'stamp', '.gn'],
    ['terminal-yellow', 'type', '.ty'],
  ] as const)('%s plays %s; heading and count keep their final text from the first frame', (theme, motion, part) => {
    boot(theme)
    const { container } = render(header(dev()))
    expect(document.documentElement.dataset.titleMotion).toBe(motion)
    expect(container.querySelector('.mh')).toHaveClass('tm-play')
    expect(container.querySelector(part)).not.toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Dev' })).toHaveTextContent(/^Dev$/)
    const status = screen.getByRole('status')
    if (theme === 'construction-grid') expect(screen.getByRole('img', { name: String(total()) })).toBeInTheDocument()
    else expect(status).toHaveTextContent(`${total()} links`)
    if (theme === 'index-grid') expect(container.querySelector('.gh-count')).toHaveTextContent(new RegExp(`^${total()}$`))
  })
  test('reduced motion: no play class (final state at once)', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
    boot('index-grid')
    const { container } = render(header(dev()))
    expect(container.querySelector('.tm-play')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Dev' })).toBeInTheDocument()
  })
})

describe('replay', () => {
  test('the title and count remount on a group change only, not on a re-render or a new link', () => {
    boot('index-grid')
    const { rerender } = render(header(dev()))
    const h1 = screen.getByRole('heading', { level: 1 })
    const count = document.querySelector('.gh-count')
    const g = dev()
    rerender(<GroupHeader group={g} title={g.name} links={[...collectLinks(g, false), { ...g.links[0], id: 'new' }]} onOpenAll={vi.fn()} onSelectGroup={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1 })).toBe(h1)
    expect(document.querySelector('.gh-count')).toBe(count)
    rerender(header(dev().groups[0]))
    expect(screen.getByRole('heading', { level: 1 })).not.toBe(h1)
    expect(document.querySelector('.gh-count')).not.toBe(count)
  })
  test('motionKey: group id; one key for every search query; smart collections by name', () => {
    expect(motionKey('g1', 'Dev')).toBe('g1')
    expect(motionKey('g1', 'Renamed')).toBe('g1')
    expect(motionKey(null, 'Search: a')).toBe(motionKey(null, 'Search: ab'))
    expect(motionKey(null, 'Reading list')).not.toBe(motionKey(null, 'Work'))
  })
})

describe('frequent switching', () => {
  const tmPlay = () => document.querySelector('.mh')!.classList.contains('tm-play')
  test('a switch within RAPID_MS of the previous one lands still; a later one plays again', () => {
    vi.useFakeTimers()
    boot('index-grid')
    const [a, b] = [dev(), dev().groups[0]]
    const { rerender } = render(header(a))
    expect(tmPlay()).toBe(true) // mount
    vi.advanceTimersByTime(RAPID_MS + 50)
    rerender(header(b))
    expect(tmPlay()).toBe(true)
    vi.advanceTimersByTime(150)
    rerender(header(a))
    expect(tmPlay()).toBe(false)
    vi.advanceTimersByTime(RAPID_MS - 100)
    rerender(header(b))
    expect(tmPlay()).toBe(false) // measured from the previous switch, not the last played one
    vi.advanceTimersByTime(RAPID_MS + 50)
    rerender(header(a))
    expect(tmPlay()).toBe(true)
  })
  test('counts move from the previous group\'s count, never on mount, and not when unchanged', () => {
    vi.useFakeTimers()
    boot('terminal-yellow')
    const [a, b] = [dev(), dev().groups[0]]
    const { rerender, container } = render(header(a))
    const tick = () => container.querySelector<HTMLElement>('.tm-tick')!
    expect(tick()).not.toHaveAttribute('data-tm')
    vi.advanceTimersByTime(RAPID_MS + 50)
    rerender(header(b))
    expect(tick()).toHaveAttribute('data-tm')
    expect(tick().style.getPropertyValue('--from')).toBe(String(total()))
    expect(tick()).toHaveTextContent(String(collectLinks(b, true).length))
    const twin = { ...b, id: 'twin' } // same count, other group
    vi.advanceTimersByTime(RAPID_MS + 50)
    rerender(header(twin))
    expect(tick()).not.toHaveAttribute('data-tm')
  })
  test('TY: the count never ticks across 1, so the word after it always matches ("1 links" / "6 link" never shown)', () => {
    vi.useFakeTimers()
    boot('terminal-yellow')
    const games = findGroup(useLibrary.getState().collection, SAMPLE.groups.find((g) => g.name === 'Games')!.id)!
    const { rerender, container } = render(header(dev()))
    const tick = () => container.querySelector<HTMLElement>('.tm-tick')!
    for (const g of [games, dev()]) {
      vi.advanceTimersByTime(RAPID_MS + 50)
      rerender(header(g))
      expect(container.querySelector('.mh')).toHaveClass('tm-play')
      expect(tick()).not.toHaveAttribute('data-tm')
      const n = collectLinks(g, false).length
      expect(screen.getByRole('status')).toHaveTextContent(new RegExp(`^${n} ${n === 1 ? 'link' : 'links'}\\b`))
    }
  })
  test('odometer: every digit rolls up from blank on first entry; on a switch only changed digits roll, by the distance', () => {
    vi.useFakeTimers()
    boot('index-grid')
    const { rerender, container } = render(header(dev()))
    expect(container.querySelectorAll('.od-roll')).toHaveLength(String(total()).length)
    vi.advanceTimersByTime(RAPID_MS + 50)
    const b = dev().groups[0]
    rerender(header(b))
    const n = collectLinks(b, false).length
    const rolls = [...container.querySelectorAll<HTMLElement>('.od-roll')]
    expect(rolls).toHaveLength(1) // ones digit; the tens digit of the old count just goes
    expect(rolls[0].style.getPropertyValue('--n')).toBe(String(n - (total() % 10)))
    expect(container.querySelector('.gh-count')).toHaveTextContent(new RegExp(`^${n}$`))
  })
})

describe('slot', () => {
  test('validated like the other slots', () => {
    expect(normalizeThemeSettings({ slots: { titleMotion: 'type' } }).theme.slots).toEqual({ titleMotion: 'type' })
    const bad = normalizeThemeSettings({ slots: { titleMotion: 'spin' } })
    expect(bad.theme.slots).toEqual({})
    expect(bad.issues).toContain('Unknown value "spin" for slots.titleMotion')
  })
  test('built-ins carry their motion; a user preset starts at none unless it opts in', () => {
    const r = (settings: unknown) => resolveTheme({ settings, device: null, url: null, systemDark: true }).slots.titleMotion
    expect(r({ base: 'index-grid' })).toBe('rise')
    expect(r({ base: 'catalog-number' })).toBe('flap')
    const preset = (slots = {}) => ({ base: 'p1', presets: [{ id: 'p1', name: 'Mine', theme: { base: 'index-grid', slots } }] })
    expect(r(preset())).toBe('none')
    expect(r(preset({ titleMotion: 'stamp' }))).toBe('stamp')
  })
})
