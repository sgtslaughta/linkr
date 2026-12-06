import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Link } from '../../model/types'
import { PulsePlot } from './PulsePlot'

const at = (added: string) => ({ added }) as Link

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-06T12:00:00'))
})
afterEach(() => vi.useRealTimers())

test('one crisp hairline per non-empty month; the busiest spans the full width', () => {
  // 4 in 2026-12, 1 in 2026-06, 1 outside the 12-month window
  const links = ['2026-12-01T10:00:00', '2026-12-02T10:00:00', '2026-12-03T10:00:00', '2026-12-04T10:00:00', '2026-06-10T10:00:00', '2025-06-10T10:00:00'].map(at)
  render(<PulsePlot links={links} title="Dev" />)
  const svg = screen.getByRole('img')
  const segs = [...svg.querySelector('path')!.getAttribute('d')!.matchAll(/M0 ([\d.]+)h([\d.]+)/g)].map(([, y, w]) => [Number(y), Number(w)])
  expect(segs).toHaveLength(2)
  for (const [y, w] of segs) {
    expect(y % 1).toBe(0.5)
    expect(w).toBeGreaterThanOrEqual(1)
  }
  expect(segs[1][1]).toBe(272)
  expect(segs[0][1]).toBe(68)
  expect(screen.getByText('2026-01 to 2026-12 · 5 added')).toBeInTheDocument()
})

test('a tiny month still draws at least 1px', () => {
  const links = [...Array.from({ length: 400 }, () => at('2026-12-01T10:00:00')), at('2026-11-01T10:00:00')]
  render(<PulsePlot links={links} title="Dev" />)
  const d = screen.getByRole('img').querySelector('path')!.getAttribute('d')!
  expect(d).toMatch(/h1M0/)
})
