import { isMac } from '../keys/keymap'

/** The undo shortcut as this platform writes it: "⌘Z" on a Mac, "Ctrl+Z" elsewhere. */
export const undoHint = (mac = isMac()) => (mac ? '⌘Z' : 'Ctrl+Z')

/** A phone or touch screen: no keyboard to press shortcuts on, so hints that name keys stay out (P3-065). */
export const touchOnly = () => !!window.matchMedia?.('(max-width: 767px), (pointer: coarse)').matches
