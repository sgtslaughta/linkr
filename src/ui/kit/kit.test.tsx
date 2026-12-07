import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useState } from 'react'
import { Dialog } from './Dialog'
import { MenuButton } from './Menu'
import { Toaster, toast, useToasts } from './toast'
import { EmptyState } from './EmptyState'
import { tipText } from '../tooltip/testkit'
import { Switch } from './Switch'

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
    expect(tipText(x)).toBeTruthy()
    await user.click(x)
    expect(onClose).toHaveBeenCalled()
  })

  it('renders nothing when closed', () => {
    render(<Dialog open={false} title="T" onClose={() => {}}>x</Dialog>)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('MenuButton', () => {
  it('checkbox items always show a 16px outlined box; only the checked one has a tick', async () => {
    const user = userEvent.setup()
    render(
      <MenuButton
        label="View"
        title="View options"
        items={[
          { label: 'On', title: 'On', onSelect: () => {}, checked: true },
          { label: 'Off', title: 'Off', onSelect: () => {}, checked: false },
        ]}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'View' }))
    const box = (name: string) => screen.getByRole('menuitemcheckbox', { name }).querySelector('svg.mb-box')!
    for (const name of ['On', 'Off']) {
      expect(box(name)).toHaveAttribute('width', '16')
      expect(box(name).querySelector('rect')).toHaveAttribute('stroke', 'currentColor')
      expect(box(name)).not.toHaveClass('off')
    }
    expect(box('On').querySelector('path')).not.toBeNull()
    expect(box('Off').querySelector('path')).toBeNull()
  })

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
    expect(tipText(button)).toEqual('More actions')
    await user.click(button)
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const items = screen.getAllByRole('menuitem')
    items.forEach((el) => expect(el.hasAttribute('title') || el.hasAttribute('aria-description')).toBe(true))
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
    // the reason is on the row (visible, not only a native title) and described to screen readers
    expect(item).toHaveTextContent('Do C')
    expect(item).toHaveAttribute('aria-description', 'Do C')
    expect(item).not.toHaveAttribute('title')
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
  const log = () => screen.getByRole('status')

  it('announces messages only, without re-reading the region; action runs and dismisses', async () => {
    const user = userEvent.setup()
    const run = vi.fn()
    render(<Toaster />)
    act(() => toast('Moved “X” to Trash', { label: 'Undo', run }))
    expect(log()).toHaveAttribute('aria-live', 'polite')
    expect(log()).toHaveAttribute('aria-atomic', 'false')
    expect(log()).toHaveTextContent('Moved “X” to Trash')
    expect(log()).not.toHaveTextContent('Undo')
    const undo = screen.getByRole('button', { name: 'Undo' })
    expect(tipText(undo)).toEqual(expect.stringMatching(/Ctrl\+Z/))
    await user.click(undo)
    expect(run).toHaveBeenCalledTimes(1)
    expect(log()).toBeEmptyDOMElement()
  })

  it('auto-dismisses after 6000 ms', () => {
    vi.useFakeTimers()
    render(<Toaster />)
    act(() => toast('Saved'))
    act(() => void vi.advanceTimersByTime(5999))
    expect(log()).toHaveTextContent('Saved')
    act(() => void vi.advanceTimersByTime(1))
    expect(log()).toBeEmptyDOMElement()
  })

  it('pauses dismissal while hovered', () => {
    vi.useFakeTimers()
    render(<Toaster />)
    act(() => toast('Saved'))
    const el = document.querySelector('.toast') as HTMLElement
    act(() => void fireEvent.mouseEnter(el))
    act(() => void vi.advanceTimersByTime(10000))
    expect(log()).toHaveTextContent('Saved')
    act(() => void fireEvent.mouseLeave(el))
    act(() => void vi.advanceTimersByTime(6000))
    expect(log()).toBeEmptyDOMElement()
  })

  it('pauses while focused, even if the pointer leaves; Dismiss returns focus', () => {
    vi.useFakeTimers()
    render(
      <>
        <button>Before</button>
        <Toaster />
      </>,
    )
    act(() => toast('Saved'))
    const before = screen.getByRole('button', { name: 'Before' })
    const dismissBtn = screen.getByRole('button', { name: 'Dismiss' })
    before.focus()
    act(() => dismissBtn.focus())
    const el = document.querySelector('.toast') as HTMLElement
    act(() => void fireEvent.mouseEnter(el))
    act(() => void fireEvent.mouseLeave(el))
    act(() => void vi.advanceTimersByTime(10000))
    expect(log()).toHaveTextContent('Saved')
    act(() => dismissBtn.click())
    expect(log()).toBeEmptyDOMElement()
    expect(before).toHaveFocus()
  })

  it('renders inside the open modal dialog so it stays visible and operable', async () => {
    const user = userEvent.setup()
    render(
      <>
        <DialogHarness onClose={() => {}} />
        <Toaster />
      </>,
    )
    expect(document.body).toContainElement(log())
    await user.click(screen.getByRole('button', { name: 'Open import' }))
    act(() => toast('Imported'))
    expect(screen.getByRole('dialog')).toContainElement(log())
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(log()).toHaveTextContent('Imported')
  })

  it('keeps a pending toast mounted as it moves into and out of a dialog', async () => {
    const user = userEvent.setup()
    render(
      <>
        <DialogHarness onClose={() => {}} />
        <Toaster />
      </>,
    )
    act(() => toast('Pending'))
    const node = document.querySelector('.toast')
    await user.click(screen.getByRole('button', { name: 'Open import' }))
    expect(screen.getByRole('dialog')).toContainElement(node as HTMLElement)
    expect(document.querySelector('.toast')).toBe(node)
    await user.keyboard('{Escape}')
    expect(document.querySelector('.toast')).toBe(node)
    expect(document.body).toContainElement(node as HTMLElement)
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

  it('uses the requested heading level', () => {
    render(<EmptyState title="Nothing" helper="Add one." level={3} />)
    expect(screen.getByRole('heading', { level: 3, name: 'Nothing' })).toBeInTheDocument()
  })

  it('P2-070: the help link is glued to the helper, never alone on a line', () => {
    render(<EmptyState title="Nothing" helper="No links yet." help="smart-collections" />)
    const glue = document.querySelector('.empty-state p .nowrap')!
    expect(glue.textContent?.startsWith('\u00a0')).toBe(true)
    expect(glue.querySelector('.help-link')).not.toBeNull()
  })
})

describe('Dialog lifecycle', () => {
  it('reopens cleanly and returns focus each time', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<DialogHarness onClose={onClose} />)
    const opener = screen.getByRole('button', { name: 'Open import' })
    for (let i = 0; i < 2; i++) {
      await user.click(opener)
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Done' }))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(opener).toHaveFocus()
    }
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('native cancel and close events call onClose', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<DialogHarness onClose={onClose} />)
    await user.click(screen.getByRole('button', { name: 'Open import' }))
    const cancel = new Event('cancel', { cancelable: true })
    act(() => void screen.getByRole('dialog').dispatchEvent(cancel))
    expect(cancel.defaultPrevented).toBe(true)
    expect(onClose).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Open import' }))
    await act(async () => {
      ;(screen.getByRole('dialog') as HTMLDialogElement).close()
      await new Promise((r) => setTimeout(r))
    })
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('stays open through a StrictMode remount', async () => {
    const onClose = vi.fn()
    render(
      <StrictMode>
        <Dialog open title="Strict" onClose={onClose}>
          x
        </Dialog>
      </StrictMode>,
    )
    await act(() => new Promise((r) => setTimeout(r, 10)))
    expect(screen.getByRole('dialog', { name: 'Strict' })).toHaveAttribute('open')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('Tab wraps inside the dialog', async () => {
    const user = userEvent.setup()
    render(<DialogHarness onClose={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Open import' }))
    const done = screen.getByRole('button', { name: 'Done' })
    expect(done).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
    await user.tab({ shift: true })
    expect(done).toHaveFocus()
  })

  it('falls back to <main> when the opener is gone', async () => {
    const user = userEvent.setup()
    function Gone() {
      const [open, setOpen] = useState(false)
      return (
        <main tabIndex={-1}>
          {!open && <button onClick={() => setOpen(true)}>Open</button>}
          <Dialog open={open} title="T" onClose={() => setOpen(false)}>
            x
          </Dialog>
        </main>
      )
    }
    render(<Gone />)
    await user.click(screen.getByRole('button', { name: 'Open' }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('main')).toHaveFocus()
  })
})

describe('MenuButton in context', () => {
  const items = [{ label: 'A', title: 'Do A', onSelect: () => {} }]

  it('closes on a click elsewhere without taking focus back', async () => {
    const user = userEvent.setup()
    render(
      <>
        <MenuButton label="More" title="More actions" items={items} />
        <input aria-label="Elsewhere" />
      </>,
    )
    await user.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.click(screen.getByRole('textbox', { name: 'Elsewhere' }))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Elsewhere' })).toHaveFocus()
  })

  it('Escape in a menu inside a dialog closes only the menu', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <Dialog open title="T" onClose={onClose}>
        <MenuButton label="More" title="More actions" items={items} />
      </Dialog>,
    )
    await user.click(screen.getByRole('button', { name: 'More' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'More' })).toHaveFocus()
  })
})

describe('Switch', () => {
  it('disabled: click, Enter and Space change nothing, and it keeps focus', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Switch label="Auto" checked={false} disabled why="Read-only library" onChange={onChange} />)
    const sw = screen.getByRole('switch')
    await user.click(sw)
    act(() => sw.focus())
    expect(sw).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(onChange).not.toHaveBeenCalled()
    expect(sw).toHaveAttribute('aria-disabled', 'true')
    act(() => sw.blur())
    expect(tipText(sw)).toBe('Read-only library')
  })
})
