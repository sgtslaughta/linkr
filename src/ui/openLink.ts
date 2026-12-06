import { isSafeUrl } from '../model/url'

/** Open a safe url in a new tab, or a new window with `how: 'window'`. Unsafe urls (javascript: …) never open. */
export function openLink(url: string, how: 'tab' | 'window' = 'tab') {
  if (isSafeUrl(url)) window.open(url, '_blank', how === 'window' ? 'noopener,noreferrer,popup' : 'noopener,noreferrer')
}
