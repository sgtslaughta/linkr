import { expect, it } from 'vitest'
import { parseUrlParams } from './urlParams'

it('parses theme, mode, demo, surface', () => {
  expect(parseUrlParams('?theme=index-grid&mode=dark&demo=1&surface=help')).toEqual({ theme: { base: 'index-grid', mode: 'dark' }, demo: true, surface: 'help' })
  expect(parseUrlParams('')).toEqual({ theme: null, demo: false, surface: null })
  expect(parseUrlParams('?mode=dark').theme).toEqual({ mode: 'dark' })
  expect(parseUrlParams('?theme=evil').theme).toEqual({ base: 'evil' })
  expect(parseUrlParams('?surface=evil').surface).toBeNull()
})
