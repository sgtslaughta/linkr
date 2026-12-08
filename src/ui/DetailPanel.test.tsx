import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { DetailPanel } from './DetailPanel'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import type { Link } from '../model/types'

afterEach(() => act(() => useLibrary.getState().load(structuredClone(SAMPLE))))

const base: Link = { id: 'l1', url: 'https://example.test/', title: 'Example', added: '2026-01-01T00:00:00Z', updated: '2026-01-02T00:00:00Z' }

function renderPanel(link: Link, onTogglePin = vi.fn()) {
  render(
    <DetailPanel
      link={link}
      settings={structuredClone(SAMPLE.settings)}
      onEditLink={vi.fn()}
      onMoveLink={vi.fn()}
      onTrashLink={vi.fn()}
      onTogglePin={onTogglePin}
    />,
  )
  return onTogglePin
}

it('an unpinned link shows a Pin button with aria-pressed=false that calls onTogglePin', async () => {
  const onTogglePin = renderPanel(base)
  const btn = screen.getByRole('button', { name: 'Pin' })
  expect(btn).toHaveAttribute('aria-pressed', 'false')
  await userEvent.setup().click(btn)
  expect(onTogglePin).toHaveBeenCalledTimes(1)
})

it('a pinned link shows an Unpin button with aria-pressed=true', () => {
  renderPanel({ ...base, pinned: true })
  const btn = screen.getByRole('button', { name: 'Unpin' })
  expect(btn).toHaveAttribute('aria-pressed', 'true')
})

it('the pin button is disabled when the library is read-only', () => {
  act(() => useLibrary.getState().load(structuredClone(SAMPLE), true))
  renderPanel(base)
  expect(screen.getByRole('button', { name: 'Pin' })).toBeOff()
})

it('notes that Delete keeps the link in Trash for 30 days, except when read-only', () => {
  const { unmount } = render(<DetailPanel link={base} settings={structuredClone(SAMPLE.settings)} onEditLink={vi.fn()} onMoveLink={vi.fn()} onTrashLink={vi.fn()} onTogglePin={vi.fn()} />)
  expect(screen.getByText('Moves to Trash for 30 days')).toBeInTheDocument()
  unmount()
  act(() => useLibrary.getState().load(structuredClone(SAMPLE), true))
  renderPanel(base)
  expect(screen.queryByText('Moves to Trash for 30 days')).toBeNull()
})

it('notes render as safe markdown: bold, code and a safe link; script and javascript: stay text', () => {
  renderPanel({ ...base, notes: '**Key** `x`\n[docs](https://d.test/) [bad](javascript:alert(1)) <script>x</script>' })
  expect(screen.getByText('Key').tagName).toBe('STRONG')
  expect(screen.getByText('x').tagName).toBe('CODE')
  expect(screen.getByRole('link', { name: 'docs' })).toHaveAttribute('href', 'https://d.test/')
  expect(screen.queryByRole('link', { name: 'bad' })).toBeNull()
  expect(screen.getByText(/\[bad\]\(javascript:alert\(1\)\) <script>x<\/script>/)).toBeInTheDocument()
})

it('read-only: Move to Trash and Move to… call nothing on click, Enter or Space', async () => {
  const user = userEvent.setup()
  const trash = vi.fn()
  const move = vi.fn()
  act(() => useLibrary.setState({ readOnly: true }))
  render(<DetailPanel link={base} settings={structuredClone(SAMPLE.settings)} onEditLink={vi.fn()} onMoveLink={move} onTrashLink={trash} onTogglePin={vi.fn()} />)
  for (const name of ['Move to Trash', 'Move to…']) {
    const b = screen.getByRole('button', { name })
    await user.click(b)
    act(() => b.focus())
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
  }
  expect(trash).not.toHaveBeenCalled()
  expect(move).not.toHaveBeenCalled()
  act(() => useLibrary.setState({ readOnly: false }))
})

it('labels the main actions: Edit, Copy URL and Move to Trash, with the Trash note beside it (R15)', () => {
  renderPanel(base)
  for (const name of ['Open', 'Edit', 'Copy URL', 'Move to Trash']) {
    expect(screen.getByRole('button', { name })).toHaveTextContent(name)
  }
  const trash = screen.getByRole('button', { name: 'Move to Trash' })
  expect(trash.closest('.d-del')).toHaveTextContent('Moves to Trash for 30 days')
})
