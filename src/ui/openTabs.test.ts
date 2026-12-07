import { ALWAYS_ASK_ABOVE, NO_CONFIRM_KEY, mustAsk, openTabs } from './openTabs'

afterEach(() => vi.restoreAllMocks())
const spy = (impl?: () => Window | null) => vi.spyOn(window, 'open').mockImplementation(impl ?? (() => ({}) as Window))

test('opens each url in order', () => {
  const s = spy()
  expect(openTabs(['http://a', 'http://b', 'http://c'])).toEqual({ opened: 3, blocked: 0 })
  expect(s.mock.calls.map((c) => c[0])).toEqual(['http://a', 'http://b', 'http://c'])
  expect(s.mock.calls[0][1]).toBe('_blank')
})

test('detaches opener of opened windows', () => {
  const w = { opener: 'x' } as unknown as Window
  spy(() => w)
  openTabs(['http://a'])
  expect(w.opener).toBeNull()
})

test('skips unsafe urls', () => {
  const s = spy()
  expect(openTabs(['javascript:alert(1)', 'http://a'])).toEqual({ opened: 1, blocked: 0 })
  expect(s).toHaveBeenCalledTimes(1)
})

test('counts opened vs blocked (window.open returns null)', () => {
  let n = 0
  spy(() => (++n === 1 ? ({}) as Window : null))
  expect(openTabs(['http://a', 'http://b', 'http://c'])).toEqual({ opened: 1, blocked: 2 })
})

test('opens synchronously: every window.open runs before it returns', () => {
  const s = spy()
  const r = openTabs(Array(20).fill('http://x'))
  expect(r).not.toBeInstanceOf(Promise)
  expect(s).toHaveBeenCalledTimes(20)
})

test("mustAsk: above the limit unless Don't ask again; above 50 always (R6)", () => {
  localStorage.removeItem(NO_CONFIRM_KEY)
  expect(mustAsk(10, 10)).toBe(false)
  expect(mustAsk(11, 10)).toBe(true)
  localStorage.setItem(NO_CONFIRM_KEY, '1')
  expect(mustAsk(11, 10)).toBe(false)
  expect(ALWAYS_ASK_ABOVE).toBe(50)
  expect(mustAsk(51, 10)).toBe(true)
  expect(mustAsk(10000, 20000)).toBe(true)
  localStorage.removeItem(NO_CONFIRM_KEY)
})
