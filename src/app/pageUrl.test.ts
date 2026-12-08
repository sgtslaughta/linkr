import { afterEach, expect, test } from 'vitest'
import { pageUrl } from './pageUrl'
import { syncHelpHash } from './helpHash'

afterEach(() => history.replaceState(null, '', '/'))

test('a // path stays on this origin when only the hash changes', () => {
  history.replaceState(null, '', 'http://localhost:3000//?demo=1')
  expect(() => history.replaceState(null, '', pageUrl('#/help/themes'))).not.toThrow()
  expect(location.origin).toBe('http://localhost:3000')
  expect(location.hash).toBe('#/help/themes')
  expect(location.search).toBe('?demo=1')
})

test('the help hash survives a // path', () => {
  history.replaceState(null, '', 'http://localhost:3000//?demo=1')
  expect(() => syncHelpHash('themes')).not.toThrow()
  expect(location.hash).toBe('#/help/themes')
  syncHelpHash(null)
  expect(location.hash).toBe('')
})

test('a hash with no query clears it', () => {
  history.replaceState(null, '', '/?a=1#/x')
  history.replaceState(null, '', pageUrl('', ''))
  expect(location.href).toBe('http://localhost:3000/')
})
