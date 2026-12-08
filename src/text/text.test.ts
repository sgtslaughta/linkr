import { expect, test } from 'vitest'
import { removedIn } from '../ui/trashFormat'
import { formatCount } from './count'
import { undoHint } from './undo'

test('060: undo hint follows the platform', () => {
  expect(undoHint(true)).toBe('⌘Z')
  expect(undoHint(false)).toBe('Ctrl+Z')
})

test('057: the Removed column reads "in N days"', () => {
  expect(removedIn(30)).toBe('in 30 days')
  expect(removedIn(1)).toBe('in 1 day')
  expect(removedIn(0)).toBe('today')
})

test('008: counts group thousands', () => {
  expect(formatCount(10000)).toBe((10000).toLocaleString())
  expect(formatCount(10000)).toMatch(/^10\D000$/)
})

test('147/045: one read-only reason with its fix; the Add link reason says why', async () => {
  const { READ_ONLY, NEED_GROUP } = await import('../ui/readOnly')
  expect(READ_ONLY).toBe('Read-only library: Save a copy… to edit') // Q13
  for (const s of [READ_ONLY, NEED_GROUP]) expect(s.length).toBeLessThanOrEqual(60)
})
