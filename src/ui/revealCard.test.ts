import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { revealBesideSheet } from './revealCard'

const rect = (left: number, right: number, top: number, bottom: number) => ({ left, right, top, bottom }) as DOMRect
let scroll: ReturnType<typeof vi.fn>

function dom(card: DOMRect, wide = true, reduced = false) {
  document.body.innerHTML = '<div id="row-l1"></div><div class="sheet"></div>'
  const el = document.getElementById('row-l1')!
  el.getBoundingClientRect = () => card
  el.scrollIntoView = scroll as unknown as typeof el.scrollIntoView
  document.querySelector('.sheet')!.getBoundingClientRect = () => rect(1000, 1440, 0, 900)
  window.matchMedia = ((q: string) => ({ matches: q.includes('1280') ? wide : reduced })) as typeof window.matchMedia
}
beforeEach(() => {
  scroll = vi.fn()
})
afterEach(() => {
  document.body.innerHTML = ''
  delete (window as { matchMedia?: unknown }).matchMedia
})

test('a card the sheet covers scrolls into view, nearest', () => {
  dom(rect(900, 1100, 100, 200))
  revealBesideSheet('l1')
  expect(scroll).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
})
test('a card beside the sheet and on screen stays put', () => {
  dom(rect(300, 500, 100, 200))
  revealBesideSheet('l1')
  expect(scroll).not.toHaveBeenCalled()
})
test('reduced motion jumps; narrow windows skip', () => {
  dom(rect(900, 1100, 100, 200), true, true)
  revealBesideSheet('l1')
  expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'auto' }))
  scroll.mockClear()
  dom(rect(900, 1100, 100, 200), false)
  revealBesideSheet('l1')
  expect(scroll).not.toHaveBeenCalled()
})
