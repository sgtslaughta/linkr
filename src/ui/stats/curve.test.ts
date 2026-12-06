import { expect, test } from 'vitest'
import { monotonePath, niceTop } from './curve'

test('niceTop: two round whole-number steps', () => {
  expect([0, 1, 2, 3, 7, 33, 40, 41, 180, 1234].map(niceTop)).toEqual([2, 2, 2, 4, 8, 40, 40, 50, 200, 1600])
})

/** Every y in the path's commands (points and control points). A cubic stays inside its control hull. */
const ys = (d: string) => [...d.matchAll(/-?[\d.]+,(-?[\d.]+)/g)].map((m) => +m[1])

test('no points: empty path', () => {
  expect(monotonePath([])).toBe('')
})

test('one point: a lone move', () => {
  expect(monotonePath([[0, 5]])).toBe('M0,5')
})

test('all zero: a flat line on the baseline', () => {
  const d = monotonePath([[0, 100], [10, 100], [20, 100], [30, 100]])
  expect(ys(d).every((y) => y === 100)).toBe(true)
})

test('never dips below the baseline (y grows downward)', () => {
  // a spike between flat zeros: a natural cubic would overshoot past 100 here
  const d = monotonePath([[0, 100], [10, 100], [20, 0], [30, 100], [40, 100], [50, 100]])
  expect(Math.max(...ys(d))).toBeLessThanOrEqual(100)
  expect(Math.min(...ys(d))).toBeGreaterThanOrEqual(0)
})

test('monotone input stays monotone', () => {
  const y = ys(monotonePath([[0, 100], [10, 90], [20, 90], [30, 20], [40, 15]]))
  for (let i = 1; i < y.length; i++) expect(y[i]).toBeLessThanOrEqual(y[i - 1])
})

test('starts and ends on the data', () => {
  const d = monotonePath([[0, 50], [10, 20]])
  expect(d.startsWith('M0,50')).toBe(true)
  expect(d.endsWith('10,20')).toBe(true)
})
