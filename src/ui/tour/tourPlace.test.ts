import { afterEach, expect, test, vi } from 'vitest'
import { placeCard, revealTarget } from './tourPlace'

const VIEWS = [[390, 844], [768, 1024], [1440, 900]]
const TARGETS = [
  { left: 190, top: 8, right: 520, bottom: 46 }, // search
  { left: 1000, top: 8, right: 1100, bottom: 46 }, // a tool
  { left: 0, top: 100, right: 248, bottom: 900 }, // nav (tall, left)
  { left: 1120, top: 100, right: 1440, bottom: 900 }, // detail (tall, right)
]
const W = 340
const H = 220

test('a placed card is inside the viewport and never overlaps its target', () => {
  for (const [vw, vh] of VIEWS)
    for (const r of TARGETS) {
      const p = placeCard(r, Math.min(W, vw - 16), H, vw, vh)
      if (!p) continue
      const w = Math.min(W, vw - 16)
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.x + w).toBeLessThanOrEqual(vw)
      expect(p.y + H).toBeLessThanOrEqual(vh)
      const apart = p.x >= r.right || p.x + w <= r.left || p.y >= r.bottom || p.y + H <= r.top
      expect(apart).toBe(true)
    }
})

test('desktop gives every target a spot; side placements rest low, clear of the toolbar', () => {
  for (const r of TARGETS) expect(placeCard(r, W, H, 1440, 900)).not.toBeNull()
  const side = placeCard(TARGETS[3], W, H, 1440, 900)!
  expect(side.y).toBeGreaterThan(400)
})

test('no room: null, so the card is centered', () => {
  expect(placeCard({ left: 0, top: 0, right: 390, bottom: 844 }, 340, 220, 390, 844)).toBeNull()
})

afterEach(() => vi.restoreAllMocks())

test('revealTarget scrolls the target into view, never the page sideways (P1-001)', () => {
  const el = document.createElement('button')
  document.body.append(el)
  // a target past the right edge: the browser's inline 'nearest' would scroll the page left
  el.scrollIntoView = vi.fn(() => void Object.defineProperty(window, 'scrollX', { value: 51, configurable: true }))
  const to = vi.spyOn(window, 'scrollTo').mockImplementation(() => void Object.defineProperty(window, 'scrollX', { value: 0, configurable: true }))
  revealTarget(el, false)
  expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest', behavior: 'auto' })
  expect(to).toHaveBeenCalledWith({ left: 0, top: window.scrollY })
  expect(window.scrollX).toBe(0)
  el.remove()
})
