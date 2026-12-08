import { describe, expect, it } from 'vitest'
import { ICON_DATA_MAX, isSafeIcon, isSafePreview } from './iconUrl'

describe('isSafeIcon', () => {
  const png = (n: number) => 'data:image/png;base64,' + 'A'.repeat(n)
  const LINK = 'https://x.test/page'
  it('accepts same-origin http(s) and small raster data:', () => {
    expect(isSafeIcon('https://x.test/f.ico', LINK)).toBe(true)
    expect(isSafeIcon('http://jenkins.corp:8080/f.ico', 'http://jenkins.corp:8080/job/1')).toBe(true)
    expect(isSafeIcon(png(100))).toBe(true)
  })
  it('rejects remote icons from another origin, or with no link to compare', () => {
    expect(isSafeIcon('http://evil.test/f.ico', 'http://jenkins.corp:8080/')).toBe(false)
    expect(isSafeIcon('http://jenkins.corp/f.ico', 'http://jenkins.corp:8080/')).toBe(false)
    expect(isSafeIcon('https://cdn.x.test/f.ico', 'http://intranet.corp/')).toBe(false)
    expect(isSafeIcon('https://x.test/f.ico', 'http://x.test/')).toBe(false)
    expect(isSafeIcon('https://x.test/f.ico')).toBe(false)
  })
  it('rejects svg, script, blob, url breakouts, oversize data:', () => {
    for (const v of ['data:image/svg+xml;base64,AAAA', 'javascript:alert(1)', 'data:text/html;base64,AAAA', 'blob:https://x.test/1', 'https://x.test/a"b', 'https://x.test/a b', 'ftp://x.test/f.ico', png(ICON_DATA_MAX), ''])
      expect(isSafeIcon(v, LINK), v.slice(0, 30)).toBe(false)
  })
  it('maxData lifts the size cap for stored icons', () => {
    expect(isSafeIcon(png(ICON_DATA_MAX), LINK, Infinity)).toBe(true)
  })
})

describe('isSafePreview', () => {
  const LINK = 'https://x.test/page'
  const png = 'data:image/png;base64,AAAA'
  it('shows other origins only when remote is on', () => {
    expect(isSafePreview('https://cdn.test/og.png', LINK, true)).toBe(true)
    expect(isSafePreview('https://cdn.test/og.png', LINK, false)).toBe(false)
  })
  it('always allows same-origin and raster data:', () => {
    for (const r of [true, false]) {
      expect(isSafePreview('https://x.test/og.png', LINK, r)).toBe(true)
      expect(isSafePreview(png, LINK, r)).toBe(true)
    }
  })
  it('always refuses javascript:, svg data:, breakouts', () => {
    for (const r of [true, false])
      for (const v of ['javascript:alert(1)', 'data:image/svg+xml;base64,PHN2Zz4=', 'https://c.test/a"b', 'ftp://c.test/a.png', ''])
        expect(isSafePreview(v, LINK, r), v).toBe(false)
  })
})
