const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'ftp:', 'mailto:', 'file:'])

export function isSafeUrl(url: string): boolean {
  try {
    return SAFE_PROTOCOLS.has(new URL(url.trim()).protocol)
  } catch {
    return false
  }
}

/** https, or plain http only for localhost; never with a user name or password (tokens go to the real host). */
export function secureHost(host: string): boolean {
  try {
    const u = new URL(host)
    if (u.username || u.password) return false
    return u.protocol === 'https:' || (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1'))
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

const count = (s: string, c: string) => s.split(c).length - 1

/** Strip sentence punctuation; closers only while unbalanced (keeps `Foo_(bar)`). */
export function trimTrail(s: string): string {
  for (;;) {
    const t = /[.,;:!?'">]$/.test(s)
      ? s.slice(0, -1)
      : s.endsWith(')') && count(s, ')') > count(s, '(')
        ? s.slice(0, -1)
        : s.endsWith(']') && count(s, ']') > count(s, '[')
          ? s.slice(0, -1)
          : s
    if (t === s) return s
    s = t
  }
}
