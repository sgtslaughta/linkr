import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, toast, useToasts } from './toast'

const toasts = () => [...document.querySelectorAll<HTMLElement>('.toast')]
const status = () => screen.getByRole('status')
const alert = () => screen.getByRole('log', { name: 'Errors' })

beforeEach(() => useToasts.setState({ items: [] }))
afterEach(() => vi.useRealTimers())

describe('toast kinds', () => {
  it('plain toast() is info; each kind gets its own data-kind and an icon', () => {
    render(<Toaster />)
    act(() => {
      toast('Plain')
      toast.success('Done')
      toast.info('FYI')
    })
    expect(toasts().map((t) => t.dataset.kind).sort()).toEqual(['info', 'info', 'success'])
    for (const t of toasts()) expect(t.querySelector('svg.toast-i')).not.toBeNull()
  })

  it('errors announce assertively, stay until dismissed and keep a close button', () => {
    vi.useFakeTimers()
    render(<Toaster />)
    act(() => void toast.error('Could not save'))
    expect(alert()).toHaveTextContent('Could not save')
    expect(alert()).toHaveAttribute('aria-live', 'assertive')
    expect(status()).not.toHaveTextContent('Could not save')
    act(() => void vi.advanceTimersByTime(60_000))
    expect(alert()).toHaveTextContent('Could not save')
    act(() => screen.getByRole('button', { name: 'Dismiss' }).click())
    expect(toasts()).toHaveLength(0)
  })

  it('loading stays until updated; dismiss(id) removes it', () => {
    vi.useFakeTimers()
    render(<Toaster />)
    let id = 0
    act(() => void (id = toast.loading('Syncing…')))
    act(() => void vi.advanceTimersByTime(60_000))
    expect(status()).toHaveTextContent('Syncing…')
    act(() => toast.dismiss(id))
    expect(toasts()).toHaveLength(0)
  })
})

describe('toast.promise', () => {
  it('updates one toast in place on success and returns the promise', async () => {
    render(<Toaster />)
    let resolve!: (n: number) => void
    const p = new Promise<number>((r) => (resolve = r))
    let out!: Promise<number>
    act(() => void (out = toast.promise(p, { loading: 'Saving…', success: (n) => `Saved ${n}`, error: 'Failed' })))
    const node = toasts()[0]
    expect(node.dataset.kind).toBe('loading')
    await act(async () => resolve(3))
    expect(await out).toBe(3)
    expect(toasts()).toEqual([node])
    expect(node.dataset.kind).toBe('success')
    expect(node).toHaveTextContent('Saved 3')
  })

  it('shows the error text, from a function of the reason', async () => {
    render(<Toaster />)
    const p = Promise.reject(new Error('offline'))
    let out!: Promise<unknown>
    act(() => void (out = toast.promise(p, { loading: 'Saving…', success: 'Saved', error: (e) => `Failed: ${(e as Error).message}` })))
    await act(async () => void (await out.catch(() => {})))
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0].dataset.kind).toBe('error')
    expect(alert()).toHaveTextContent('Failed: offline')
  })
})

describe('toast stack', () => {
  it('keeps at most 3, newest in front (index 0); hover or focus expands', () => {
    render(<Toaster />)
    act(() => ['a', 'b', 'c', 'd'].forEach((m) => toast(m)))
    expect(toasts()).toHaveLength(3)
    const idx = Object.fromEntries(toasts().map((t) => [t.textContent, t.style.getPropertyValue('--i')]))
    expect(idx).toEqual({ d: '0', c: '1', b: '2' })
    const box = document.querySelector('.toasts') as HTMLElement
    expect(box.dataset.expanded).toBe('false')
    act(() => void fireEvent.mouseEnter(toasts()[0]))
    expect(box.dataset.expanded).toBe('true')
    act(() => void fireEvent.mouseLeave(toasts()[0]))
    expect(box.dataset.expanded).toBe('false')
    act(() => screen.getAllByRole('button', { name: 'Dismiss' })[1].focus())
    expect(box.dataset.expanded).toBe('true')
  })

  it('the cap evicts the oldest non-sticky toast first, keeping loading and error', () => {
    render(<Toaster />)
    act(() => {
      ;['a', 'b', 'c'].forEach((m) => toast(m))
      toast.loading('Syncing…')
      toast.error('Failed')
    })
    expect(toasts().map((t) => t.dataset.kind).sort()).toEqual(['error', 'info', 'loading'])
    expect(toasts().map((t) => t.textContent)).toContain('c')
    act(() => ['x', 'y'].forEach((m) => void toast.error(m)))
    expect(toasts().map((t) => t.textContent)).toEqual(['y', 'x', 'Failed'])
  })

  it('pauses the timer while the page is hidden', () => {
    vi.useFakeTimers()
    render(<Toaster />)
    act(() => void toast('Saved'))
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    act(() => void vi.advanceTimersByTime(10_000))
    expect(status()).toHaveTextContent('Saved')
    hidden.mockReturnValue(false)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    act(() => void vi.advanceTimersByTime(6000))
    expect(toasts()).toHaveLength(0)
  })

  it('Esc dismisses the focused toast without reaching an open dialog', () => {
    render(<Toaster />)
    act(() => void toast('Saved'))
    act(() => screen.getByRole('button', { name: 'Dismiss' }).focus())
    const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    act(() => void document.activeElement?.dispatchEvent(ev))
    expect(ev.defaultPrevented).toBe(true)
    expect(toasts()).toHaveLength(0)
  })

  it('a horizontal touch swipe dismisses; a short one snaps back', () => {
    render(<Toaster />)
    act(() => void toast('Swipe me'))
    const el = toasts()[0]
    const swipe = (dx: number) => {
      fireEvent.pointerDown(el, { pointerType: 'touch', clientX: 100, pointerId: 1 })
      fireEvent.pointerMove(el, { pointerType: 'touch', clientX: 100 + dx, pointerId: 1 })
      fireEvent.pointerUp(el, { pointerType: 'touch', clientX: 100 + dx, pointerId: 1 })
    }
    act(() => swipe(20))
    expect(toasts()).toHaveLength(1)
    act(() => swipe(140))
    expect(toasts()).toHaveLength(0)
  })
})
