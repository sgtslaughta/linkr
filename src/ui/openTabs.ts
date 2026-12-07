import { isSafeUrl } from '../model/url'

export interface OpenCount {
  opened: number
  blocked: number
}

/**
 * Open urls in new tabs, in order. Unsafe urls are skipped.
 * Synchronous on purpose: call it straight from the click/key handler, with no await before it,
 * or the browser no longer sees a user gesture and blocks every tab.
 * No 'noopener' feature: it makes window.open return null even on success,
 * so the opener is cleared by hand and null means the pop-up was blocked.
 */
export function openTabs(urls: string[], failed?: string[]): OpenCount {
  // ponytail: no 'noreferrer' because it nulls the return value. The default referrer policy
  // (strict-origin-when-cross-origin) sends the origin only; the hash route is never sent.
  const r: OpenCount = { opened: 0, blocked: 0 }
  for (const url of urls.filter(isSafeUrl)) {
    const w = window.open(url, '_blank')
    if (w) {
      w.opener = null
      r.opened++
    } else {
      r.blocked++
      failed?.push(url)
    }
  }
  return r
}

/** Device pref (not synced): skip the "Open N links?" question on this device. */
export const NO_CONFIRM_KEY = 'linkr:open-tabs-no-confirm'

/** True unless this device chose "Don't ask again". Blocked storage (private mode) means ask. */
export function askBeforeOpen(): boolean {
  try {
    return !localStorage.getItem(NO_CONFIRM_KEY)
  } catch {
    return true
  }
}

/** Above this many tabs Open all always asks, even after "Don't ask again": thousands of tabs can crash the browser. */
export const ALWAYS_ASK_ABOVE = 50

/** Ask before opening `n` tabs? Above the user's limit (unless this device opted out), and always above 50. */
export const mustAsk = (n: number, confirmAbove: number): boolean =>
  n > ALWAYS_ASK_ABOVE || (n > confirmAbove && askBeforeOpen())

/** With blocked storage the choice is simply not kept. */
export function setAskBeforeOpen(ask: boolean) {
  try {
    if (ask) localStorage.removeItem(NO_CONFIRM_KEY)
    else localStorage.setItem(NO_CONFIRM_KEY, '1')
  } catch {
    // storage blocked: nothing to keep
  }
}
