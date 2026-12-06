import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Dialog } from './Dialog'
import { MenuButton } from './Menu'
import { Toaster, toast, useToasts } from './toast'
import { EmptyState } from './EmptyState'

afterEach(() => {
  vi.useRealTimers()
  useToasts.setState({ items: [] })
})

function DialogHarness({ onClose }: { onClose(): void }) {
  const [open, setOpen] = useState(false)
  const close = () => (onClose(), setOpen(false))
  return (
    <>
      <button onClick={() => setOpen(true)}>Open import</button>
      <Dialog open={open} title="Import bookmarks" onClose={close} footer={<button onClick={close}>Done</button>}>
        <p>Body</p>
      </Dialog>
    </>
  )
}

describe('Dialog', () => {
  it('is a named modal; Escape closes; focus returns to the opener', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<DialogHarness onClose={onClose} />)
    const opener = screen.getByRole('button', { name: 'Open import' })
    await user.click(opener)
    const dlg = screen.getByRole('dialog', { name: 'Import bookmarks' })
    expect(dlg).toHaveAttribute('aria-modal', 'true')
    expect(dlg).toContainElement(document.activeElement as HTMLElement)
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(opener).toHaveFocus()
  })

  it('close button has a tooltip and closes', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<DialogHarness onClose={onClose} />)
    await user.click(screen.getByRole('button', { name: 'Open import' }))
    const x = screen.getByRole('button', { name: 'Close' })
    expect(x).toHaveAttribute('title')
    await user.click(x)
    expect(onClose).toHaveBeenCalled()
  })

  it('renders nothing when closed', () => {
    render(<Dialog open={false} title="T" onClose={() => {}}>x</Dialog>)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('MenuButton', () => {
  const setup = () => {
    const a = vi.fn()
    const b = vi.fn()
    const c = vi.fn()
    render(
      <MenuButton
        label="More"
        title="More actions"
        items={[
          { label: 'A', title: 'Do A', onSelect: a },
          { label: 'B', title: 'Do B', onSelect: b, shortcut: 'B' },
          { label: 'C', title: 'Do C', onSelect: c, disabled: true },
        ]}
      />,
    )
    return { a, b, c, button: screen.getByRole('button', { name: 'More' }) }
  }

  it('opens, arrows between items, Enter selects and closes', async () => {
    const user = userEvent.setup()
    const { b, button } = setup()
    expect(button).toHaveAttribute('aria-haspopup', 'menu')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveAttribute('title', 'More actions')
    await user.click(button)
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const items = screen.getAllByRole('menuitem')
    items.forEach((el) => expect(el).toHaveAttribute('title'))
    expect(items[0]).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(items[1]).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(b).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(button).toHaveFocus()
  })

  it('Escape closes and refocuses the button', async () => {
    const user = userEvent.setup()
    const { button } = setup()
    await user.click(button)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(button).toHaveFocus()
  })

  it('disabled item is aria-disabled and Enter does nothing', async () => {
    const user = userEvent.setup()
    const { c, button } = setup()
    await user.click(button)
    const item = screen.getByRole('menuitem', { name: /C/ })
    expect(item).toHaveAttribute('aria-disabled', 'true')
    await user.keyboard('{End}')
    expect(item).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(c).not.toHaveBeenCalled()
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('ArrowDown on the button opens the menu; ArrowUp wraps to last', async () => {
    const user = userEvent.setup()
    const { button } = setup()
    button.focus()
    await user.keyboard('{ArrowDown}')
    const items = screen.getAllByRole('menuitem')
    expect(items[0]).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(items[2]).toHaveFocus()
  })
})

describe('toast', () => {
  it('announces in a status region; action runs and dismisses', async () => {
    const user = userEvent.setup()
    const run = vi.fn()
    render(<Toaster />)
    act(() => toast('Moved “X” to Trash', { label: 'Undo', run }))
    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-live', 'polite')
    expect(status).toHaveTextContent('Moved “X” to Trash')
    const undo = screen.getByRole('button', { name: 'Undo' })
    expect(undo).toHaveAttribute('title')
    await user.click(undo)
    expect(run).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Moved “X” to Trash')).toBeNull()
  })

  it('auto-dismisses after 6000 ms', () => {
    vi.useFakeTimers()
    render(<Toaster />)
    act(() => toast('Saved'))
    act(() => void vi.advanceTimersByTime(5999))
    expect(screen.getByText('Saved')).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(1))
    expect(screen.queryByText('Saved')).toBeNull()
  })

  it('pauses dismissal while hovered or focused', () => {
    vi.useFakeTimers()
    render(<Toaster />)
    act(() => toast('Saved'))
    const el = screen.getByText('Saved').closest('.toast') as HTMLElement
    act(() => el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    act(() => void vi.advanceTimersByTime(10000))
    expect(screen.getByText('Saved')).toBeInTheDocument()
    act(() => el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })))
    act(() => void vi.advanceTimersByTime(6000))
    expect(screen.queryByText('Saved')).toBeNull()
  })
})

describe('EmptyState', () => {
  it('renders a heading and helper line plus optional action', () => {
    render(
      <EmptyState title="Trash is empty" helper="Deleted links stay here for 30 days.">
        <button>Import</button>
      </EmptyState>,
    )
    expect(screen.getByRole('heading', { name: 'Trash is empty' })).toBeInTheDocument()
    expect(screen.getByText('Deleted links stay here for 30 days.').tagName).toBe('P')
    expect(screen.getByRole('button', { name: 'Import' })).toBeInTheDocument()
  })
})
