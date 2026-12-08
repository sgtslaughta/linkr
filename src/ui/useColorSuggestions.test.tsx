import { act, renderHook } from '@testing-library/react'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useColorSuggestions } from './useColorSuggestions'

afterEach(() => document.documentElement.style.removeProperty('--tag-1'))

test("the theme's --tag-N colors, then library colors, deduped as #RRGGBB", () => {
  document.documentElement.style.setProperty('--tag-1', '#112233')
  act(() => {
    const c = structuredClone(SAMPLE)
    c.settings.tags = { a: { color: '#abcdef' }, b: { color: '#ABCDEF' } }
    useLibrary.getState().load(c)
  })
  const list = renderHook(() => useColorSuggestions()).result.current()
  expect(list[0]).toBe('#112233')
  expect(list.filter((c) => c === '#ABCDEF')).toHaveLength(1)
  expect(list.length).toBeLessThanOrEqual(12)
})
