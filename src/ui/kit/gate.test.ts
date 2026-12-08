import { expect, it, vi } from 'vitest'
import { gate } from './gate'

it('is aria-disabled with no click handler while off', () => {
  const p = gate(true, vi.fn())
  expect(p['aria-disabled']).toBe(true)
  expect(p.onClick).toBeUndefined()
})

it('passes the handler through while on, with no aria-disabled', () => {
  const fn = vi.fn()
  const p = gate(false, fn)
  expect(p['aria-disabled']).toBeUndefined()
  expect(p.onClick).toBe(fn)
})
