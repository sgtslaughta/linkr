import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { configure } from '@testing-library/react'
import { useUi } from './store/ui'
import { shared } from './ui/tooltip/tipNode'
import { readTour, useTourStore } from './ui/tour/tourStore'

// ponytail: CI and parallel agents load the CPU; 1 s findBy/waitFor flakes there. Tests still fail fast on real bugs (15 s test cap).
configure({ asyncUtilTimeout: 5000 })

// jsdom has no modal <dialog> support (node-environment tests have no DOM at all)
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.show = function (this: HTMLDialogElement) {
    this.open = true
  }
  // Like browsers: the close event is queued, not fired synchronously.
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.open) return
    this.open = false
    setTimeout(() => this.dispatchEvent(new Event('close')))
  }
}

// jsdom has no layout: CodeMirror measures text via Range rects (coordsIn), which throws without these.
if (typeof Range !== 'undefined') {
  const rect = () => new DOMRect()
  Range.prototype.getClientRects ??= () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList
  Range.prototype.getBoundingClientRect ??= rect
}

// No network in tests: fetch fails like an offline browser unless a test stubs it.
globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch'))

// jsdom has constructable CSSStyleSheet but no document.adoptedStyleSheets.
if (typeof Document !== 'undefined' && !('adoptedStyleSheets' in Document.prototype)) {
  const sheets = new WeakMap<Document, CSSStyleSheet[]>()
  Object.defineProperty(Document.prototype, 'adoptedStyleSheets', {
    configurable: true,
    get(this: Document) {
      return sheets.get(this) ?? []
    },
    set(this: Document, v: CSSStyleSheet[]) {
      sheets.set(this, [...v])
    },
  })
}

// A control that is off for a reason uses aria-disabled (focusable, so its tooltip is reachable); `disabled` still counts.
expect.extend({
  toBeOff(el: Element) {
    const pass = (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true'
    return { pass, message: () => `expected ${el.outerHTML.slice(0, 80)} ${pass ? 'not ' : ''}to be disabled or aria-disabled` }
  },
})

// A missing React key (e.g. a <Tooltip> wrapping a mapped element, key left on the child) fails the test.
const consoleError = console.error
let keyWarnings = 0
console.error = (...args: unknown[]) => {
  if (typeof args[0] === 'string' && /unique "key" prop/.test(args[0])) keyWarnings++
  consoleError(...args)
}

// The dialog store is module state: no test inherits another's open dialog.
afterEach(() => {
  if (keyWarnings) {
    keyWarnings = 0
    throw new Error('React warned about a missing unique "key" (move it onto the outer <Tooltip>)')
  }
  shared.modality = 'mouse' // module state: no test inherits another's last key
  useUi.setState({ dialog: null })
  // the onboarding tour is module state too: each test starts unseen
  if (typeof localStorage !== 'undefined') localStorage.removeItem('linkr:tour')
  useTourStore.setState(readTour())
})
