import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { place } from './place'
import { Tooltip } from './Tooltip'
import { Dialog } from '../kit/Dialog'
import { useDraggable } from '@dnd-kit/core'
import { DndShell, isDragging } from '../Dnd'
import { ViewSwitcher } from '../views/ViewSwitcher'
import type { ViewId } from '../../views/registry'

const VP = { w: 1440, h: 900 }
const TIP = { w: 80, h: 24 }

describe('place', () => {
  it('centres above the anchor', () => {
    expect(place({ x: 100, y: 100, w: 40, h: 20 }, TIP, 'top', VP)).toEqual({ x: 80, y: 68, side: 'top' })
  })
  it('flips to bottom when there is no room above', () => {
    expect(place({ x: 100, y: 10, w: 40, h: 20 }, TIP, 'top', VP)).toMatchObject({ side: 'bottom', y: 38 })
  })
  it('shifts inside the left margin', () => {
    expect(place({ x: 0, y: 100, w: 40, h: 20 }, TIP, 'top', VP)).toMatchObject({ x: 8 })
  })
  it('flips right to left at the right edge', () => {
    expect(place({ x: 1420, y: 100, w: 20, h: 20 }, TIP, 'right', VP).side).toBe('left')
  })
  it('stays fully on screen at 390px', () => {
    const r = place({ x: 360, y: 800, w: 24, h: 24 }, { w: 200, h: 40 }, 'right', { w: 390, h: 844 })
    expect(r.x).toBeGreaterThanOrEqual(8)
    expect(r.x + 200).toBeLessThanOrEqual(382)
    expect(r.y + 40).toBeLessThanOrEqual(836)
  })
})

const tipOf = () => screen.getByRole('tooltip', { hidden: true })

function setup() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  // Testing Library only drains its own setTimeout(0) under fake timers when it sees a `jest` global.
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) })
  return userEvent.setup({ delay: null })
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Tooltip', () => {
  it('opens on keyboard focus, is wired via aria-describedby, Esc hides it without moving focus', async () => {
    const user = setup()
    render(
      <Tooltip label="Add link" shortcut="A">
        <button aria-label="Add link" />
      </Tooltip>,
    )
    await user.tab()
    const btn = screen.getByRole('button', { name: 'Add link' })
    const tip = screen.getByRole('tooltip')
    expect(tip).toBeVisible()
    expect(tip).toHaveTextContent('Add link')
    expect(tip.querySelector('kbd')).toHaveTextContent('A')
    expect(btn).toHaveAttribute('aria-describedby', tip.id)
    await user.keyboard('{Escape}')
    expect(tipOf()).not.toBeVisible()
    expect(document.activeElement).toBe(btn)
  })

  it('opens after 500 ms of hover and stays while the pointer is over it', async () => {
    const user = setup()
    render(
      <Tooltip label="Edit link">
        <button>Edit</button>
      </Tooltip>,
    )
    await user.hover(screen.getByRole('button'))
    act(() => void vi.advanceTimersByTime(499))
    expect(tipOf()).not.toBeVisible()
    act(() => void vi.advanceTimersByTime(1))
    expect(tipOf()).toBeVisible()
    // Hoverable: crossing onto the tooltip within the grace period keeps it open.
    fireEvent.pointerLeave(screen.getByRole('button'), { pointerType: 'mouse' })
    fireEvent.pointerEnter(tipOf(), { pointerType: 'mouse' })
    act(() => void vi.advanceTimersByTime(1000))
    expect(tipOf()).toBeVisible()
    fireEvent.pointerLeave(tipOf(), { pointerType: 'mouse' })
    act(() => void vi.advanceTimersByTime(100))
    expect(tipOf()).not.toBeVisible()
  })

  it('never opens on touch', async () => {
    setup()
    render(
      <Tooltip label="Move to">
        <button>Row</button>
      </Tooltip>,
    )
    const btn = screen.getByRole('button')
    fireEvent.pointerDown(btn, { pointerType: 'touch' })
    fireEvent.pointerEnter(btn, { pointerType: 'touch' })
    act(() => btn.focus())
    act(() => void vi.advanceTimersByTime(2000))
    expect(tipOf()).not.toBeVisible()
  })

  it('only one tooltip is open at a time', async () => {
    const user = setup()
    render(
      <>
        <Tooltip label="First">
          <button>One</button>
        </Tooltip>
        <Tooltip label="Second">
          <button>Two</button>
        </Tooltip>
      </>,
    )
    await user.tab()
    expect(screen.getByRole('tooltip')).toHaveTextContent('First')
    await user.hover(screen.getByRole('button', { name: 'Two' }))
    act(() => void vi.advanceTimersByTime(500))
    const open = screen.getAllByRole('tooltip')
    expect(open).toHaveLength(1)
    expect(open[0]).toHaveTextContent('Second')
  })

  it('suppresses the native title while shown and restores it after', async () => {
    const user = setup()
    render(
      <Tooltip label="Delete link">
        <button title="Delete link">Del</button>
      </Tooltip>,
    )
    const btn = screen.getByRole('button')
    await user.tab()
    expect(btn).not.toHaveAttribute('title')
    await user.tab()
    expect(btn).toHaveAttribute('title', 'Delete link')
  })

  it('closes on scroll after a hover open', async () => {
    const user = setup()
    render(
      <Tooltip label="Open link">
        <button>Go</button>
      </Tooltip>,
    )
    await user.hover(screen.getByRole('button'))
    act(() => void vi.advanceTimersByTime(500))
    expect(tipOf()).toBeVisible()
    fireEvent.scroll(window)
    expect(tipOf()).not.toBeVisible()
  })

  it('animates unless reduced motion is preferred', async () => {
    const mq = (reduce: boolean) => (q: string) => ({ matches: reduce && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} })
    vi.stubGlobal('matchMedia', mq(true))
    const user = setup()
    const { unmount } = render(
      <Tooltip label="Add group">
        <button>G</button>
      </Tooltip>,
    )
    await user.tab()
    expect(screen.getByRole('tooltip')).not.toHaveAttribute('data-animate')
    unmount()
    vi.stubGlobal('matchMedia', mq(false))
    render(
      <Tooltip label="Add group">
        <button>G</button>
      </Tooltip>,
    )
    await user.tab()
    expect(screen.getByRole('tooltip')).toHaveAttribute('data-animate')
  })

  it('shows no tooltip for the autofocus of a dialog opened with Enter: one Esc closes the dialog', async () => {
    const user = setup()
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>Open</button>
          <Dialog open={open} title="Edit link" onClose={() => setOpen(false)}>
            <Tooltip label="Generate a shortname">
              <button>Generate</button>
            </Tooltip>
          </Dialog>
        </>
      )
    }
    render(<Harness />)
    await user.tab()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: 'Generate' })).toHaveFocus()
    expect(screen.queryByRole('tooltip')).toBeNull()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('P3-041: Esc on a keyboard-focus tooltip in a dialog closes the tooltip and the dialog', async () => {
    const user = setup()
    function Harness() {
      const [open, setOpen] = useState(true)
      return (
        <Dialog open={open} title="Welcome" onClose={() => setOpen(false)}>
          <Tooltip label="Generate a shortname">
            <button>Generate</button>
          </Tooltip>
        </Dialog>
      )
    }
    render(<Harness />)
    await user.tab({ shift: true }) // to Close: its "Close (Esc)" tooltip shows
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
    expect(tipOf()).toBeVisible()
    expect(tipOf()).toHaveTextContent('Close (Esc)')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull() // one Esc: tooltip and dialog
  })

  it('P3-041: a hover tooltip in a dialog takes one Esc, the dialog the next (WCAG 1.4.13)', async () => {
    const user = setup()
    function Harness() {
      const [open, setOpen] = useState(true)
      return (
        <Dialog open={open} title="Welcome" onClose={() => setOpen(false)}>
          <button>Generate</button>
        </Dialog>
      )
    }
    render(<Harness />)
    await user.hover(screen.getByRole('button', { name: 'Close', hidden: true }))
    act(() => void vi.advanceTimersByTime(500))
    expect(tipOf()).toBeVisible()
    await user.keyboard('{Escape}')
    expect(tipOf()).not.toBeVisible()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('P3-052: Close is the first stop in a dialog', () => {
    render(
      <Dialog open title="Group links" onClose={() => {}} footer={<button>Apply</button>}>
        <button>Domain</button>
      </Dialog>,
    )
    const stops = screen.getByRole('dialog').querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    expect(stops[0]).toBe(screen.getByRole('button', { name: 'Close' }))
  })

  it('shows inside a dialog once focus is moved with Tab or an arrow', async () => {
    const user = setup()
    render(
      <Dialog open title="Edit link" onClose={() => {}}>
        <Tooltip label="First">
          <button>One</button>
        </Tooltip>
        <Tooltip label="Second">
          <button>Two</button>
        </Tooltip>
      </Dialog>,
    )
    await user.tab()
    const tip = screen.getByRole('tooltip')
    expect(screen.getByRole('dialog')).toContainElement(tip)
  })

  it('yields Esc to a keyboard drag: Space hides the tooltip, Esc then cancels the drag', async () => {
    const user = setup()
    function Grip() {
      const { attributes, listeners, setNodeRef } = useDraggable({ id: 'x' })
      return (
        <Tooltip label="Drag to move">
          <button ref={setNodeRef} {...attributes} {...listeners} aria-label="Drag GitHub" />
        </Tooltip>
      )
    }
    render(
      <DndShell>
        <Grip />
      </DndShell>,
    )
    await user.tab()
    expect(screen.getByRole('tooltip')).toHaveTextContent('Drag to move')
    await user.keyboard(' ')
    expect(tipOf()).not.toBeVisible()
    expect(isDragging()).toBe(true)
    await user.keyboard('{Escape}')
    expect(isDragging()).toBe(false)
  })

  it('shares one tooltip node across 1000 anchors', () => {
    render(
      <>
        {Array.from({ length: 1000 }, (_, i) => (
          <Tooltip key={i} label={`Open link ${i}`}>
            <button>{i}</button>
          </Tooltip>
        ))}
      </>,
    )
    expect(document.querySelectorAll('[role=tooltip]').length).toBeLessThanOrEqual(1)
  })

  it('adds its id to an existing aria-describedby only while shown', async () => {
    const user = setup()
    render(
      <Tooltip label="Rename group">
        <button aria-describedby="hint">Rename</button>
      </Tooltip>,
    )
    const btn = screen.getByRole('button')
    await user.tab()
    expect(btn).toHaveAttribute('aria-describedby', `hint ${screen.getByRole('tooltip').id}`)
    await user.keyboard('{Escape}')
    expect(btn).toHaveAttribute('aria-describedby', 'hint')
  })

  it('unmounting while open hides it, restores the title and releases Esc', async () => {
    const user = setup()
    const { unmount } = render(
      <Tooltip label="Open link">
        <button title="Open link">Go</button>
      </Tooltip>,
    )
    const btn = screen.getByRole('button')
    await user.tab()
    expect(btn).not.toHaveAttribute('title')
    unmount()
    expect(btn).toHaveAttribute('title', 'Open link')
    expect(tipOf()).not.toBeVisible()
    const esc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true })
    document.body.dispatchEvent(esc)
    expect(esc.defaultPrevented).toBe(false)
  })

  it('does not clobber a title the parent changed while shown', async () => {
    const user = setup()
    const { rerender } = render(
      <Tooltip label="Pin link">
        <button title="Pin link">P</button>
      </Tooltip>,
    )
    const btn = screen.getByRole('button')
    await user.hover(btn)
    rerender(
      <Tooltip label="Unpin link">
        <button title="Unpin link">P</button>
      </Tooltip>,
    )
    await user.unhover(btn)
    act(() => void vi.advanceTimersByTime(100))
    expect(btn).toHaveAttribute('title', 'Unpin link')
  })
})

describe('keyboard intent in the view switcher', () => {
  const Harness = () => {
    const [v, setV] = useState<ViewId>('cards')
    return <ViewSwitcher value={v} onChange={setV} />
  }
  const tip = () => document.getElementById('lr-tooltip')

  it('ArrowRight moves focus and shows the tooltip of the new radio', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.tab()
    await user.keyboard('{ArrowRight}')
    const on = screen.getAllByRole('radio').find((r) => r === document.activeElement)!
    expect(on.getAttribute('aria-describedby') ?? '').toContain('lr-tooltip')
    expect(tip()!.hidden).toBe(false)
  })

  it('a letter key is not keyboard intent: focus moved afterwards shows no tooltip', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.keyboard('x')
    const [, second] = screen.getAllByRole('radio')
    act(() => second.focus())
    expect(second.getAttribute('aria-describedby') ?? '').not.toContain('lr-tooltip')
  })
})
