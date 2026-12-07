/** Sync status copy shared by sync.ts and the UI. */

/** Appended to offline/error messages while unsaved edits exist only in this tab. */
export const AT_RISK = "Unsaved edits aren't kept on this device — don't close this tab."
/** Status message of a source that only saves when asked (a file that downloads). */
export const SAVE_TO_DOWNLOAD = 'Save to download'
/** A download-on-save library whose browser copy is gone: the file the user downloaded is the only other copy. */
export const COPY_LOST = "Couldn't read this library's browser copy. Open your linkr.yaml with Choose file… to continue."
export const PLAIN_LEFT =
  "Couldn't remove the unencrypted copy of this library from this device, so it wasn't encrypted. Try again."
/** 'saved' status message after an outside change was reloaded silently. */
export const updatedFrom = (name: string) => `Updated from ${name}`

export const setAside = (name: string) =>
  `Unsaved edits to ${name} on this device couldn't be read, so they were set aside (Sources → Set-aside copies). Your library was loaded from the source.`
export const notKept = (name: string) =>
  `Unsaved edits to ${name} on this device couldn't be read or set aside. They were left unchanged, and nothing is kept on this device until you reload. Your library was loaded from the source.`
