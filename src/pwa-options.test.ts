import { PWA_OPTIONS } from './pwa-options'

type Rule = NonNullable<typeof PWA_OPTIONS.workbox.runtimeCaching>[number]
const rules = PWA_OPTIONS.workbox.runtimeCaching ?? []
const idx = (h: string) => rules.findIndex((r) => r.handler === h)

/** Workbox: function matchers get the URL; RegExps on a cross-origin URL must match at index 0. */
const hit = (r: Rule, href: string) => {
  const url = new URL(href)
  const p = r.urlPattern
  if (typeof p === 'function') return !!p({ url, request: {} as Request, sameOrigin: false, event: {} as never })
  if (p instanceof RegExp) return p.exec(href)?.index === 0
  return false
}
const first = (href: string) => rules.find((r) => hit(r, href))?.handler

test('favicons: cache-first, 500 entries, 200 only, purge on quota error', () => {
  const r = rules[idx('CacheFirst')]!
  expect(r.options?.cacheName).toBe('linkr-favicons')
  expect(r.options?.expiration).toMatchObject({ maxEntries: 500, purgeOnQuotaError: true })
  expect(r.options?.cacheableResponse?.statuses).toEqual([200])
  for (const u of ['https://wiki.corp/favicon.ico', 'http://10.0.0.5:8080/favicon.ico?x=1', 'https://icons.duckduckgo.com/ip3/a.com.ico', 'https://www.google.com/s2/favicons?domain=a.com'])
    expect(first(u)).toBe('CacheFirst')
})

test('nothing else is cached', () => {
  for (const u of [
    'https://bucket.s3.amazonaws.com/linkr.yaml?X-Amz-Signature=abc',
    'https://raw.githubusercontent.com/o/r/main/linkr.yaml',
    'https://wiki.corp/page',
  ])
    expect(first(u)).toBeUndefined()
})

test('git host APIs are network-only and listed before the favicon rule', () => {
  expect(idx('NetworkOnly')).toBeLessThan(idx('CacheFirst'))
  for (const u of ['https://api.github.com/gists/x', 'https://gitlab.com/api/v4/snippets/1', 'https://gitlab.corp/api/v4/projects/1/repository/files/favicon.ico?ref=main'])
    expect(first(u)).toBe('NetworkOnly')
})

test('manifest', () => {
  const m = PWA_OPTIONS.manifest as { start_url: string; share_target: { action: string } }
  expect(m.share_target.action).toBe('./#/add')
  expect(m.start_url).toBe('./')
  expect(PWA_OPTIONS.registerType).toBe('prompt')
})
