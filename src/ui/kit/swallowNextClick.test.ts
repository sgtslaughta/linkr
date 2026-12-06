import { afterEach, expect, test, vi } from 'vitest'
import { swallowNextClick } from './swallowNextClick'

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms))
const btn = document.createElement('button')
document.body.append(btn)
const onClick = vi.fn()
btn.addEventListener('click', onClick)
afterEach(() => onClick.mockClear())
const press = (type: 'pointerdown' | 'pointerup', pointerType: string) =>
  btn.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerType, button: 0 }))

test.each(['mouse', 'touch'])('%s: the click that ends the press is swallowed, even well after pointerup', async (pointerType) => {
  swallowNextClick() // from the dismissing pointerdown
  press('pointerup', pointerType)
  await tick() // a touch click lands 2-14 ms after pointerup
  btn.click()
  expect(onClick).not.toHaveBeenCalled()
  btn.click()
  expect(onClick).toHaveBeenCalledTimes(1) // only one
})

test('a press that never clicks disarms on the next press', async () => {
  swallowNextClick()
  press('pointerup', 'mouse')
  await tick()
  press('pointerdown', 'mouse')
  btn.click()
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('a key disarms it too (Enter on a button is a click)', async () => {
  swallowNextClick()
  await tick()
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  btn.click()
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('armed from inside the dismissing pointerdown (touch): that press does not disarm it', async () => {
  document.addEventListener('pointerdown', () => void swallowNextClick(), { once: true })
  press('pointerdown', 'touch')
  press('pointerup', 'touch')
  await tick()
  btn.click()
  expect(onClick).not.toHaveBeenCalled()
  press('pointerdown', 'touch')
  btn.click()
  expect(onClick).toHaveBeenCalledTimes(1)
})

test('the returned function disarms', () => {
  swallowNextClick()()
  btn.click()
  expect(onClick).toHaveBeenCalledTimes(1)
})
