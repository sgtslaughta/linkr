import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { writeThemeCache } from '../../theme/cache'
import { bootTheme } from '../../theme/useTheme'
import { VIEWS, type ViewId } from '../../views/registry'
import { useViewPrefs } from '../../views/viewPrefs'
import { Shell } from '../Shell'
import { RAPID_MS } from './TitleMotion'

/* The title motion in the real shell: a sidebar click plays it in every view; the RAPID gate is measured between
   group changes only, so nothing else (re-renders, store edits, view swaps, link selection) holds it back. */

const id = (name: string) => SAMPLE.groups.find((g) => g.name === name)!.id
const tmPlay = () => document.querySelector('.mh')!.classList.contains('tm-play')
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const pick = (name: string) => fireEvent.click(screen.getByRole('treeitem', { name: new RegExp(`^${name},`) }))

const built = VIEWS.map((v) => v.available)
function open(view: ViewId, base = 'index-grid') {
  VIEWS.forEach((v) => (v.available = true))
  writeThemeCache({ settings: { base }, device: null })
  act(() => bootTheme())
  const c = structuredClone(SAMPLE)
  c.settings.view = view
  c.settings.theme = { base }
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: id('Dev'), linkId: null })
  })
  render(<Shell />)
}

beforeEach(() => {
  localStorage.clear()
  useViewPrefs.setState({ cache: {} })
  vi.useFakeTimers()
})
afterEach(() => {
  VIEWS.forEach((v, i) => (v.available = built[i]))
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe.each(['cards', 'table', 'start', 'miller'] as const)('%s view', (view) => {
  test('plays on first entry and on a sidebar switch; a switch within RAPID_MS lands still', () => {
    open(view)
    expect(tmPlay()).toBe(true) // first entry after load
    act(() => vi.advanceTimersByTime(150))
    pick('Games') // first switch soon after load: the gate counts switches, not the mount
    expect(title()).toBe('Games')
    expect(tmPlay()).toBe(true)
    act(() => vi.advanceTimersByTime(RAPID_MS - 100))
    pick('Reading')
    expect(title()).toBe('Reading')
    expect(tmPlay()).toBe(false)
    act(() => vi.advanceTimersByTime(RAPID_MS + 50))
    pick('Work')
    expect(tmPlay()).toBe(true)
  })

  test('re-renders and store edits between switches never suppress it', () => {
    open(view)
    act(() => vi.advanceTimersByTime(RAPID_MS + 50))
    pick('Games')
    for (let i = 0; i < 5; i++) {
      act(() => vi.advanceTimersByTime(RAPID_MS / 2))
      // unrelated edits: a link selection, a settings change, a rename of another group
      act(() => useLibrary.getState().select({ groupId: id('Games'), linkId: SAMPLE.groups.find((g) => g.name === 'Games')!.links[0].id }))
      act(() => useLibrary.getState().edit((c) => void (c.groups.find((g) => g.id === id('Work'))!.name = `Work ${i}`)))
      act(() => useLibrary.getState().setStatus('saving'))
    }
    expect(tmPlay()).toBe(true) // still the same play: no re-render restarted or cancelled it
    act(() => vi.advanceTimersByTime(50))
    pick('Reading')
    expect(tmPlay()).toBe(true)
  })
})

test('Catalog Number: the flap board plays on a sidebar switch in the shell', () => {
  open('cards', 'catalog-number')
  act(() => vi.advanceTimersByTime(RAPID_MS + 50))
  pick('Games')
  expect(tmPlay()).toBe(true)
  expect(screen.getByRole('heading', { level: 1, name: 'Games' }).querySelector('.flap')).not.toBeNull()
})

test('reduced motion: no play class in any view', () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
  for (const view of ['cards', 'table', 'start', 'miller'] as const) {
    open(view)
    act(() => vi.advanceTimersByTime(RAPID_MS + 50))
    pick('Games')
    expect(title()).toBe('Games')
    expect(document.querySelector('.tm-play')).toBeNull()
    cleanup()
  }
})
