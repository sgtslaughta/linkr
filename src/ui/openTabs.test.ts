import { openTabs } from './openTabs'

afterEach(() => vi.restoreAllMocks())
const spy = (impl?: () => Window | null) => vi.spyOn(window, 'open').mockImplementation(impl ?? (() => ({}) as Window))

test('opens each url in order', () => {
  const s = spy()
  expect(openTabs(['http://a', 'http://b', 'http://c'], 15, () => true)).toBe('opened')
  expect(s.mock.calls.map((c) => c[0])).toEqual(['http://a', 'http://b', 'http://c'])
  expect(s.mock.calls[0][1]).toBe('_blank')
})

test('detaches opener of opened windows', () => {
  const w = { opener: 'x' } as unknown as Window
  spy(() => w)
  openTabs(['http://a'], 15, () => true)
  expect(w.opener).toBeNull()
})

test('cancelled above threshold when not confirmed', () => {
  const s = spy()
  const urls = Array.from({ length: 16 }, (_, i) => `http://x/${i}`)
  expect(openTabs(urls, 15, () => false)).toBe('cancelled')
  expect(s).not.toHaveBeenCalled()
})

test('no confirm at the threshold', () => {
  spy()
  const confirm = vi.fn(() => false)
  expect(openTabs(Array(15).fill('http://x'), 15, confirm)).toBe('opened')
  expect(confirm).not.toHaveBeenCalled()
})

test('blocked when a window.open returns null', () => {
  let n = 0
  spy(() => (++n === 2 ? null : ({}) as Window))
  expect(openTabs(['http://a', 'http://b', 'http://c'], 15, () => true)).toBe('blocked')
})
