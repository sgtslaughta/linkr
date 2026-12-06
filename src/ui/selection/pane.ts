import { useEffect, useSyncExternalStore } from 'react'
import { create } from 'zustand'

/** The detail pane shows (layout.css hides .detail below this width). */
export const DETAIL_PANE = '(min-width: 1100px)'

/** The Selection summary (with its actions) is mounted in the detail pane. */
const usePane = create<{ summary: boolean }>(() => ({ summary: false }))

/** Called by the summary while it is mounted. */
export function useMarkSummary() {
  useEffect(() => {
    usePane.setState({ summary: true })
    return () => usePane.setState({ summary: false })
  }, [])
}

const subscribe = (fn: () => void) => {
  const mq = window.matchMedia?.(DETAIL_PANE)
  mq?.addEventListener('change', fn)
  return () => mq?.removeEventListener('change', fn)
}
const wide = () => !!window.matchMedia?.(DETAIL_PANE).matches

/** The Selection pane is on screen with the bulk actions: the bar then only needs the count and Clear. */
export function usePaneActions() {
  const summary = usePane((s) => s.summary)
  return useSyncExternalStore(subscribe, wide) && summary
}
