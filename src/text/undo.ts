import { isMac } from '../keys/keymap'

/** The undo shortcut as this platform writes it: "⌘Z" on a Mac, "Ctrl+Z" elsewhere. */
export const undoHint = (mac = isMac()) => (mac ? '⌘Z' : 'Ctrl+Z')
