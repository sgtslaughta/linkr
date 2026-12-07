import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SaveStatus } from './SaveStatus'
import { useLibrary, type SaveStatus as Status } from '../store/library'
import { useSources } from '../storage/connect'
import { tipText } from './tooltip/testkit'

const sync = vi.hoisted(() => ({ needs: false }))
vi.mock('../storage/sync', async (orig) => ({
  ...(await orig<typeof import('../storage/sync')>()),
  needsFileAccess: () => sync.needs,
}))

beforeEach(() => act(() => useSources.setState({ sources: [{ id: 's', name: 'Home' } as never], activeId: 's' })))
afterEach(() => {
  sync.needs = false
  act(() => useSources.setState({ sources: [], activeId: null }))
})

const show = (s: Status, msg = '') => {
  act(() => useLibrary.getState().setStatus(s, msg))
  render(<SaveStatus onClick={() => {}} />)
  return screen.getByRole('button', { name: /^Sync:/ })
}

test.each<[Status, string]>([
  ['error', 'Error'],
  ['conflict', 'Conflict'],
])('%s never relies on colour alone: it has a glyph and a short visible label for compact mode', (s, short) => {
  const b = show(s, 'x')
  expect(b.querySelector('svg')).not.toBeNull()
  expect(b.querySelector('.sync-short')).toHaveTextContent(short)
  expect(b.querySelector('.sync-short')).toHaveAttribute('aria-hidden', 'true')
})

test('the two alert states have different glyphs', () => {
  const a = show('error').querySelector('svg')!.innerHTML
  document.body.innerHTML = ''
  expect(show('conflict').querySelector('svg')!.innerHTML).not.toBe(a)
})

test('saving pulses, saved is a plain dot (no short label)', () => {
  expect(show('saving').querySelector('i')).toHaveAttribute('data-s', 'saving')
  document.body.innerHTML = ''
  const saved = show('saved')
  expect(saved.querySelector('i')).toHaveAttribute('data-s', 'saved')
  expect(saved.querySelector('.sync-short')).toBeNull()
  expect(tipText(saved)).toBeTruthy()
})

test.each<[Status, string, string]>([
  ['saved', '', 'Saved'],
  ['saved', 'Updated from Home', 'Updated'],
  ['saved', 'Saved a copy elsewhere', 'Saved'],
  ['saving', '', 'Saving…'],
  ['unsaved', '', 'Unsaved'],
  ['offline', '', 'Offline'],
  ['error', 'x', 'Error'],
  ['locked', '', 'Locked'],
])('in a full top bar, %s %j shows one word and keeps the whole label in its tooltip', (s, msg, word) => {
  const b = show(s, msg)
  expect(b.querySelector('.sync-mid')).toHaveTextContent(new RegExp(`^${word}$`))
  expect(b.querySelector('.sync-mid')).toHaveAttribute('aria-hidden', 'true')
  const label = b.getAttribute('aria-label')!.replace(/^Sync: /, '')
  expect(tipText(b)).toContain(label)
})

test('a file that needs permission offers "Allow saving"', () => {
  sync.needs = true
  const b = show('error', "Linkr can't save to links.yaml until you allow it. Select Allow saving.")
  expect(b).toHaveAccessibleName('Sync: Allow saving')
  expect(b).toHaveTextContent('Allow saving')
})

describe('demo chip (no source)', () => {
  const mm = (reduce: boolean) =>
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
  beforeEach(() => act(() => useSources.setState({ sources: [], activeId: null })))
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  test('says demo, names the action, and pulses on entry', () => {
    mm(false)
    render(<SaveStatus onClick={() => {}} />)
    const b = screen.getByRole('button', { name: 'Demo, not saved. Get started' })
    expect(b).toHaveTextContent('Demo · not saved')
    expect(b).toHaveTextContent('Get started')
    expect(tipText(b)).toEqual(expect.stringContaining('nothing is saved'))
    expect(b.querySelector('i')).toHaveClass('pulse')
  })

  test('click asks for the Welcome dialog', async () => {
    mm(false)
    const fn = vi.fn()
    window.addEventListener('linkr:welcome', fn)
    render(<SaveStatus onClick={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: /Demo, not saved/ }))
    expect(fn).toHaveBeenCalledOnce()
    window.removeEventListener('linkr:welcome', fn)
  })

  test('reduced motion: no pulse class, label still there', () => {
    mm(true)
    render(<SaveStatus onClick={() => {}} />)
    expect(screen.getByRole('button').querySelector('i')).not.toHaveClass('pulse')
  })

  test('pulses again 2 min after an edit', () => {
    mm(false)
    vi.useFakeTimers()
    render(<SaveStatus onClick={() => {}} />)
    act(() => useLibrary.setState({ rev: useLibrary.getState().rev + 1 }))
    const before = screen.getByRole('button').querySelector('i')
    act(() => void vi.advanceTimersByTime(120_000))
    expect(screen.getByRole('button').querySelector('i')).not.toBe(before)
  })
})

test('a silent reload after an outside change says where it came from', () => {
  expect(show('saved', 'Updated from Home')).toHaveAccessibleName('Sync: Updated from Home')
  document.body.innerHTML = ''
  expect(show('saved')).toHaveAccessibleName('Sync: Saved · Home')
})
