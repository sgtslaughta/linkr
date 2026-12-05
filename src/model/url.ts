const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'ftp:', 'mailto:', 'file:'])

export function isSafeUrl(url: string): boolean {
  try {
    return SAFE_PROTOCOLS.has(new URL(url.trim()).protocol)
  } catch {
    return false
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url.trim()).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}
