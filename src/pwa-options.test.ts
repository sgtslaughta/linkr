import { PWA_OPTIONS } from './pwa-options'

const rules = PWA_OPTIONS.workbox?.runtimeCaching ?? []
const hit = (r: (typeof rules)[number], url: string) => {
  const p = r.urlPattern
  return p instanceof RegExp ? p.test(url) : typeof p === 'function' ? !!p({ url: new URL(url) } as never) : false
}

test('favicons are cached cache-first, 2000 entries', () => {
  const r = rules.find((x) => x.handler === 'CacheFirst')!
  expect(r.options?.cacheName).toBe('linkr-favicons')
  expect(r.options?.expiration?.maxEntries).toBe(2000)
  expect(hit(r, 'https://wiki.corp/favicon.ico')).toBe(true)
})

test('git host APIs are never cached', () => {
  const r = rules.find((x) => x.handler === 'NetworkOnly')!
  expect(hit(r, 'https://api.github.com/gists/x')).toBe(true)
  expect(hit(r, 'https://gitlab.com/api/v4/snippets/1')).toBe(true)
  expect(hit(r, 'https://gitlab.corp/api/v4/projects/1')).toBe(true)
})

test('manifest', () => {
  const m = PWA_OPTIONS.manifest as { start_url: string; share_target: { action: string } }
  expect(m.share_target.action).toBe('./#/add')
  expect(m.start_url).toBe('./')
  expect(PWA_OPTIONS.registerType).toBe('prompt')
})
