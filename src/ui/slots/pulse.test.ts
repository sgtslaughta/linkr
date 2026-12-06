import { expect, test } from 'vitest'
import type { Link } from '../../model/types'
import { pulseBins } from './pulse'

// local times: bins and labels use local months
const at = (added: string) => ({ added }) as Link

test('pulseBins counts links per month of added, oldest first', () => {
  const links = ['2026-01-15T10:00:00', '2026-01-20T10:00:00', '2026-03-01T10:00:00'].map(at)
  expect(pulseBins(links, 3, new Date('2026-03-20T00:00:00'))).toEqual([2, 0, 1])
})

test('pulseBins drops links outside the window and spans a year boundary', () => {
  const links = ['2025-11-30T23:00:00', '2025-12-01T00:00:00', '2026-01-02T00:00:00', '2026-02-01T00:00:00'].map(at)
  expect(pulseBins(links, 2, new Date('2026-01-10T00:00:00'))).toEqual([1, 1])
})
