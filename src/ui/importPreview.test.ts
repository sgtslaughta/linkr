import { expect, test } from 'vitest'
import { calmError, readImportFile } from './importPreview'

test('deep nesting maps to a calm message', () => {
  expect(calmError(new RangeError('Maximum call stack size exceeded'))).toBe('This file is nested too deeply to import.')
  expect(calmError(new Error('boom'))).toMatch(/could not read this file/)
})

test('readImportFile turns an unexpected throw into an error', () => {
  const r = readImportFile({ toLowerCase() { throw new RangeError('x') } } as unknown as string, '')
  expect(r).toEqual({ error: 'This file is nested too deeply to import.' })
  expect(readImportFile('a.txt', 'hi')).toEqual({ error: expect.stringContaining('Choose a bookmarks HTML file') })
})
