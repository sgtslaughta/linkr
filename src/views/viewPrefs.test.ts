import { beforeEach, expect, test } from 'vitest'
import { serializeCollection } from '../model/yaml'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useSources } from '../storage/connect'
import { setDensity } from '../ui/DensityControl'
import { readViewPrefs, setViewPrefs, useViewPrefs, viewPrefsKey } from './viewPrefs'

const reload = () => useViewPrefs.setState({ cache: {} }) // a new page: the store starts empty, localStorage stays
beforeEach(() => {
  localStorage.clear()
  reload()
  useSources.setState({ activeId: null })
})

test('the key is per library', () => expect(viewPrefsKey('s_1')).toBe('linkr:view-prefs:s_1'))

test('prefs survive a reload and stay per library', () => {
  setViewPrefs('sample', { view: 'table', density: 'spacious', table: { widths: { domain: 300 } } })
  setViewPrefs('s_1', { view: 'cards' })
  reload()
  expect(readViewPrefs('sample')).toEqual({ view: 'table', density: 'spacious', table: { widths: { domain: 300 } } })
  expect(readViewPrefs('s_1')).toEqual({ view: 'cards' })
  expect(JSON.parse(localStorage.getItem('linkr:view-prefs:sample')!).view).toBe('table')
})

test('a patch merges, and undefined removes a part', () => {
  setViewPrefs('sample', { view: 'table', density: 'compact' })
  setViewPrefs('sample', { density: undefined })
  reload()
  expect(readViewPrefs('sample')).toEqual({ view: 'table' })
})

test.each(['{nope', 'null', '[1]', '"x"', '{"view":"bogus","density":"huge","table":5}'])('untrusted storage %s is ignored', (raw) => {
  localStorage.setItem('linkr:view-prefs:sample', raw)
  expect(readViewPrefs('sample')).toEqual({})
})

test('valid parts are kept next to invalid ones; table is validated', () => {
  localStorage.setItem('linkr:view-prefs:sample', JSON.stringify({ view: 'table', density: 'huge', table: { widths: { nope: 1, domain: 9999 } } }))
  expect(readViewPrefs('sample')).toEqual({ view: 'table', table: { widths: { domain: 640 } } })
})

test('a writable library writes view and density into the YAML text', () => {
  useLibrary.getState().load(structuredClone(SAMPLE), false)
  useLibrary.getState().edit((d) => void (d.settings.view = 'table'))
  setDensity('spacious')
  const text = serializeCollection(useLibrary.getState().collection)
  expect(text).toMatch(/^ {2}view: table$/m)
  expect(text).toMatch(/density: spacious/)
  expect(localStorage.length).toBe(0)
})
