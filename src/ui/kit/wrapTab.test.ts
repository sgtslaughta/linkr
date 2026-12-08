import { afterEach, expect, test, vi } from 'vitest'
import { wrapTab } from './lightDismiss'

// I2: the overlaid Appearance panel ends in closed <details>. Their controls are in the DOM but hidden, so the wrap
// must measure from the last control Tab can reach, or Tab walks out onto the app the panel covers.
afterEach(() => vi.restoreAllMocks())

const tab = (shiftKey = false) => {
  const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true })
  return e as unknown as Parameters<typeof wrapTab>[0]
}

test('Tab wraps past a closed section, both ways', () => {
  document.body.innerHTML = `<div id="p"><button id="a">A</button><details><summary id="s">More</summary><button id="hid">X</button></details></div>`
  const root = document.getElementById('p')!
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockImplementation(function (this: HTMLElement) {
    return (this.id === 'hid' ? [] : [new DOMRect()]) as unknown as DOMRectList
  })
  const at = (id: string) => document.getElementById(id)!
  at('s').focus()
  const fwd = tab()
  wrapTab(fwd, root)
  expect(fwd.defaultPrevented).toBe(true)
  expect(document.activeElement).toBe(at('a'))
  const back = tab(true)
  wrapTab(back, root)
  expect(back.defaultPrevented).toBe(true)
  expect(document.activeElement).toBe(at('s'))
})
