import { describe, expect, it } from 'vitest'
import { hostOf, isSafeUrl, secureHost } from './url'

describe('isSafeUrl', () => {
  it.each(['https://a.com', 'http://a.com', 'mailto:x@y.z', 'ftp://a.com/f', 'file:///tmp/x'])(
    'allows %s',
    (url) => expect(isSafeUrl(url)).toBe(true),
  )

  it.each([
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'data:text/html,x',
    'vbscript:x',
    'not a url',
    '',
  ])('rejects %j', (url) => expect(isSafeUrl(url)).toBe(false))
})

describe('hostOf', () => {
  it('returns lowercase host without leading www.', () => {
    expect(hostOf('https://WWW.GitHub.com/x')).toBe('github.com')
  })

  it('returns empty string for invalid url', () => {
    expect(hostOf('nope')).toBe('')
  })
})

describe('secureHost', () => {
  it.each(['https://gitlab.com', 'https://a.b/c', 'http://localhost:9000', 'http://127.0.0.1', 'http://127.0.0.1:80/x'])('allows %s', (h) => expect(secureHost(h)).toBe(true))
  it.each(['http://127.0.0.1:80@evil.com', 'http://localhost@evil.com', 'https://user:pw@x.com', 'http://evil.com', 'http://localhost.evil.com', 'gitlab.com', ''])('rejects %s', (h) => expect(secureHost(h)).toBe(false))
})
