import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'

// jsdom has no modal <dialog> support (node-environment tests have no DOM at all)
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false
  }
}
