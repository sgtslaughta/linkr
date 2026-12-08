import { useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { DETAIL_PANE } from './selection/pane'

/**
 * Below the detail pane's breakpoint (layout.css hides `.detail` under 1100px) a link's details open as a
 * sheet, only on an explicit request: a tap on a row, `i`, or the row menu's Details. j/k never open it.
 * Without matchMedia (jsdom) the pane counts as shown, so nothing opens.
 */
export const useDetailSheet = create<{ open: boolean }>(() => ({ open: false }))

export const paneHidden = (): boolean => typeof window.matchMedia === 'function' && !window.matchMedia(DETAIL_PANE).matches

/** Open the sheet for the selected link when the pane is hidden. True when it opened. */
export function showDetails(): boolean {
  if (!paneHidden()) return false
  useDetailSheet.setState({ open: true })
  return true
}

export const closeDetails = (): void => useDetailSheet.setState({ open: false })

const subscribe = (fn: () => void) => {
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia(DETAIL_PANE) : null
  mq?.addEventListener('change', fn)
  return () => mq?.removeEventListener('change', fn)
}

/** The detail pane is hidden (re-renders when the window crosses the breakpoint). */
export const usePaneHidden = (): boolean => useSyncExternalStore(subscribe, paneHidden)
