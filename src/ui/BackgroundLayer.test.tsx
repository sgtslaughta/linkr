import { act, render, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { saveLocalBackground } from '../theme/background'
import { BackgroundLayer } from './BackgroundLayer'

const root = document.documentElement
afterEach(() => vi.restoreAllMocks())

it('renders nothing and sets nothing without a background', () => {
  const { container } = render(<BackgroundLayer bg={{ kind: 'none' }} />)
  expect(container.innerHTML).toBe('')
  expect(root.dataset.bg).toBeUndefined()
})

it('sets vars and data-bg on <html> through CSSOM, and clears them on unmount', () => {
  const { container, unmount } = render(<BackgroundLayer bg={{ kind: 'gradient', value: 'linear-gradient(red, blue)', blur: 12 }} />)
  const layer = container.querySelector('.lr-bg')!
  expect(layer.getAttribute('aria-hidden')).toBe('true')
  expect(root.style.getPropertyValue('--bg-layer')).toBe('linear-gradient(red, blue)')
  expect(root.style.getPropertyValue('--bg-blur')).toBe('12px')
  expect(root.dataset.bg).toBe('on')
  expect(document.querySelector('style')).toBeNull()
  unmount()
  expect(root.style.getPropertyValue('--bg-layer')).toBe('')
  expect(root.dataset.bg).toBeUndefined()
})

it('keeps the global local url alive under a group background: back again, same live url, no reload', async () => {
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:http://localhost/k${++n}`)
  URL.revokeObjectURL = vi.fn()
  const id = await saveLocalBackground(new File([new Uint8Array([1])], 'a.png', { type: 'image/png' }))
  const base = { kind: 'local' as const, value: id }
  const { rerender } = render(<BackgroundLayer bg={base} base={base} />)
  await waitFor(() => expect(root.style.getPropertyValue('--bg-layer')).toBe('url("blob:http://localhost/k1")'))
  const seen: string[] = []
  const watch = new MutationObserver(() => seen.push(root.style.getPropertyValue('--bg-layer')))
  watch.observe(root, { attributes: true, attributeFilter: ['style'] })
  await act(async () => rerender(<BackgroundLayer bg={{ kind: 'image', value: 'https://x.test/a.png' }} base={base} />))
  expect(root.style.getPropertyValue('--bg-layer')).toBe('url("https://x.test/a.png")')
  await act(async () => rerender(<BackgroundLayer bg={base} base={base} />))
  expect(root.style.getPropertyValue('--bg-layer')).toBe('url("blob:http://localhost/k1")')
  await act(async () => {})
  watch.disconnect()
  expect(URL.revokeObjectURL).not.toHaveBeenCalled()
  expect(URL.createObjectURL).toHaveBeenCalledTimes(1) // no idb reload (a reload mints a new url)
  expect(seen.every((v) => v === '' || v === 'url("https://x.test/a.png")' || v === 'url("blob:http://localhost/k1")')).toBe(true)
})

it('loads a local image, revokes its url on change, and falls back silently when missing', async () => {
  let n = 0
  URL.createObjectURL = vi.fn(() => `blob:http://localhost/${++n}`)
  URL.revokeObjectURL = vi.fn()
  const id = await saveLocalBackground(new File([new Uint8Array([1])], 'a.png', { type: 'image/png' }))
  const { rerender, container } = render(<BackgroundLayer bg={{ kind: 'local', value: id }} />)
  await waitFor(() => expect(root.style.getPropertyValue('--bg-layer')).toBe('url("blob:http://localhost/1")'))
  await act(async () => rerender(<BackgroundLayer bg={{ kind: 'local', value: 'bg_00000000' }} />))
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/1')
  expect(container.innerHTML).toBe('')
  expect(root.dataset.bg).toBeUndefined()
})
