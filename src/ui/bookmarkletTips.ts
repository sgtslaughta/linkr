import { create } from 'zustand'

/** Device prefs (localStorage, not synced). `done`: Linkr has received a bookmarklet save. `off`: tips are switched off. */
export const DONE_KEY = 'linkr:bookmarklet-done'
export const OFF_KEY = 'linkr:bookmarklet-tips-off'
/** The prompt has been shown in full once on this device: after that it collapses to one line (P3-062). */
export const SEEN_KEY = 'linkr:bookmarklet-tip-seen'
/** Device pref: don't look up a typed or pasted URL's page for its title (default: do). */
export const NO_LOOKUP_KEY = 'linkr:no-auto-lookup'
/** Device pref: don't load preview images from other sites (default: do). */
export const NO_REMOTE_PREVIEW_KEY = 'linkr:no-remote-previews'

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

const state = () => ({ done: read(DONE_KEY), off: read(OFF_KEY), noLookup: read(NO_LOOKUP_KEY), remotePreviews: !read(NO_REMOTE_PREVIEW_KEY) })

export const useTips = create<{ done: boolean; off: boolean; noLookup: boolean; remotePreviews: boolean }>(() => state())

/** Whether the full prompt was shown before this one (read once per mount), and mark it shown. */
export const tipSeen = () => read(SEEN_KEY)
export const markTipSeen = () => write(SEEN_KEY, true)

/** Re-read both flags from storage (tests, another tab). */
export const reloadTips = () => useTips.setState(state())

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

/** The "next time" hint after a manual add that could not look the page up. */
export const useShowNudge = () => useTips((s) => !s.off)

/** Settings ▸ This device: show preview images hosted on other sites. */
export function setRemotePreviews(on: boolean) {
  write(NO_REMOTE_PREVIEW_KEY, !on)
  useTips.setState({ remotePreviews: on })
}
