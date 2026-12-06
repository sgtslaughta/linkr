import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'

// jsdom has no modal <dialog> support (node-environment tests have no DOM at all)
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true
  }
  // Like browsers: the close event is queued, not fired synchronously.
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.open) return
    this.open = false
    setTimeout(() => this.dispatchEvent(new Event('close')))
  }
}
