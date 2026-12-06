import { isSafeUrl } from '../model/url'

export function openLink(url: string) {
  if (isSafeUrl(url)) window.open(url, '_blank', 'noopener,noreferrer')
}
