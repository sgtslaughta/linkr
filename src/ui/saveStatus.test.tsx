import { act, render, screen } from '@testing-library/react'
import { SaveStatus } from './SaveStatus'
import { useLibrary, type SaveStatus as Status } from '../store/library'
import { useSources } from '../storage/connect'

beforeEach(() => act(() => useSources.setState({ sources: [{ id: 's', name: 'Home' } as never], activeId: 's' })))
afterEach(() => act(() => useSources.setState({ sources: [], activeId: null })))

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
  expect(saved).toHaveAttribute('title')
})
