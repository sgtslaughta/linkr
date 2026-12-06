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
export function openTabs(urls: string[]): OpenCount {
  // ponytail: no 'noreferrer' because it nulls the return value. The default referrer policy
  // (strict-origin-when-cross-origin) sends the origin only; the hash route is never sent.
  const r: OpenCount = { opened: 0, blocked: 0 }
  for (const url of urls.filter(isSafeUrl)) {
    const w = window.open(url, '_blank')
    if (w) {
      w.opener = null
      r.opened++
    } else r.blocked++
  }
  return r
}
