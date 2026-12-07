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
