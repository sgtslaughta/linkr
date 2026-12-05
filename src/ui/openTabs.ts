import { isSafeUrl } from '../model/url'

export type OpenResult = 'opened' | 'cancelled' | 'blocked'

/**
 * Open urls in new tabs, in order. Unsafe urls are skipped.
 * No 'noopener' feature: it makes window.open return null even on success,
 * so the opener is cleared by hand and null means the pop-up was blocked.
 */
export function openTabs(urls: string[], confirmAbove: number, confirmFn: (n: number) => boolean): OpenResult {
  const safe = urls.filter(isSafeUrl)
  if (safe.length > confirmAbove && !confirmFn(safe.length)) return 'cancelled'
  // ponytail: no 'noreferrer' because it nulls the return value. The default referrer policy
  // (strict-origin-when-cross-origin) sends the origin only; the hash route is never sent.
  let blocked = false
  for (const url of safe) {
    const w = window.open(url, '_blank')
    if (w) w.opener = null
    else blocked = true
  }
  return blocked ? 'blocked' : 'opened'
}
