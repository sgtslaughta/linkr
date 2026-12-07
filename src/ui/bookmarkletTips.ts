import { create } from 'zustand'

/** Device prefs (localStorage, not synced). `done`: Linkr has received a bookmarklet save. `off`: tips are switched off. */
export const DONE_KEY = 'linkr:bookmarklet-done'
export const OFF_KEY = 'linkr:bookmarklet-tips-off'
/** Device pref: don't look up a typed or pasted URL's page for its title (default: do). */
export const NO_LOOKUP_KEY = 'linkr:no-auto-lookup'

const read = (k: string) => {
  try {
    return localStorage.getItem(k) === '1'
  } catch {
    return false // blocked storage: tips stay on, nothing persists
  }
}
const write = (k: string, on: boolean) => {
  try {
    if (on) localStorage.setItem(k, '1')
    else localStorage.removeItem(k)
  } catch {
    /* blocked storage: the choice lasts until reload */
  }
}

export const useTips = create<{ done: boolean; off: boolean; noLookup: boolean }>(() => ({ done: read(DONE_KEY), off: read(OFF_KEY), noLookup: read(NO_LOOKUP_KEY) }))

/** Re-read both flags from storage (tests, another tab). */
export const reloadTips = () => useTips.setState({ done: read(DONE_KEY), off: read(OFF_KEY), noLookup: read(NO_LOOKUP_KEY) })

/** The first bookmarklet save arrived: the how-to has done its job. */
export function markBookmarkletDone() {
  write(DONE_KEY, true)
  useTips.setState({ done: true })
}

/** "Don't show again" and the Library menu's "Bookmarklet tips" toggle. */
export function setTipsOff(off: boolean) {
  write(OFF_KEY, off)
  useTips.setState({ off })
}

/** The Library menu's "Look up page titles automatically" toggle. */
export function setAutoLookup(on: boolean) {
  write(NO_LOOKUP_KEY, !on)
  useTips.setState({ noLookup: !on })
}

/** The Add dialog's reminder: until the bookmarklet is used or the tips are off. */
export const useShowReminder = () => useTips((s) => !s.done && !s.off)
/** The "next time" hint after a manual add that could not look the page up. */
export const useShowNudge = () => useTips((s) => !s.off)
