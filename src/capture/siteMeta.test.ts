import { afterEach, expect, test, vi } from 'vitest'
import { fetchSiteMeta, titleFromUrl } from './siteMeta'

afterEach(() => vi.unstubAllGlobals())
const page = (html: string, type = 'text/html; charset=utf-8') => new Response(html, { headers: { 'content-type': type } })
const stub = (r: Response | Error) => {
  const f = vi.fn(async () => {
    if (r instanceof Error) throw r
    return r
  })
  vi.stubGlobal('fetch', f)
  return f
}
const sig = () => new AbortController().signal

test('titleFromUrl: host plus last meaningful segment', () => {
  expect(titleFromUrl('https://www.docs.rs/tokio')).toBe('docs.rs › tokio')
  expect(titleFromUrl('https://example.com/')).toBe('example.com')
  expect(titleFromUrl('https://example.com/blog/my-first_post.html?x=1')).toBe('example.com › my first post')
  expect(titleFromUrl('https://example.com/a/caf%C3%A9-menu/index.html')).toBe('example.com › café menu')
  expect(titleFromUrl('https://example.com/guide/latest/')).toBe('example.com › guide')
  expect(titleFromUrl('https://example.com/%E0%A4%A')).toBe('example.com › %E0%A4%A')
  expect(titleFromUrl('javascript:alert(1)')).toBe('')
  expect(titleFromUrl('nope')).toBe('')
})

test('fetchSiteMeta reads title and description, collapsing whitespace', async () => {
  const f = stub(page('<title> Hello\n  world </title><meta name="description" content=" A  big\nthing ">'))
  expect(await fetchSiteMeta('https://a.example/x', sig())).toEqual({ title: 'Hello world', description: 'A big thing' })
  expect(f).toHaveBeenCalledWith('https://a.example/x', expect.objectContaining({ method: 'GET', cache: 'no-store', mode: 'cors', credentials: 'omit', redirect: 'follow', referrerPolicy: 'no-referrer' }))
})

test('falls back to og tags and caps lengths', async () => {
  stub(page(`<meta property="og:title" content="${'t'.repeat(400)}"><meta property="og:description" content="${'d'.repeat(1200)}">`))
  const m = await fetchSiteMeta('https://a.example', sig())
  expect(m?.title).toHaveLength(300)
  expect(m?.description).toHaveLength(1000)
})

test('runs no scripts and keeps markup as text', async () => {
  stub(page('<title>&lt;b&gt;x&lt;/b&gt;</title><script>window.__ran = 1</script>'))
  expect((await fetchSiteMeta('https://a.example', sig()))?.title).toBe('<b>x</b>')
  expect((window as unknown as { __ran?: number }).__ran).toBeUndefined()
})

test('refuses non-http(s) urls without fetching', async () => {
  const f = stub(page('<title>x</title>'))
  for (const u of ['ftp://a.example', 'mailto:a@b.c', 'file:///etc/passwd', 'javascript:1', 'nope']) expect(await fetchSiteMeta(u, sig())).toBeNull()
  expect(f).not.toHaveBeenCalled()
})

test('null on network failure, non-ok, non-html or no metadata', async () => {
  const log = vi.spyOn(console, 'error')
  stub(new TypeError('Failed to fetch'))
  expect(await fetchSiteMeta('https://a.example', sig())).toBeNull()
  stub(new Response('x', { status: 404, headers: { 'content-type': 'text/html' } }))
  expect(await fetchSiteMeta('https://a.example', sig())).toBeNull()
  stub(page('{"title":"x"}', 'application/json'))
  expect(await fetchSiteMeta('https://a.example', sig())).toBeNull()
  stub(page('<p>nothing</p>'))
  expect(await fetchSiteMeta('https://a.example', sig())).toBeNull()
  expect(log).not.toHaveBeenCalled()
})

test('reads at most 512 KB', async () => {
  stub(page('<title>early</title>' + 'x'.repeat(600_000) + '<meta name="description" content="late">'))
  expect(await fetchSiteMeta('https://a.example', sig())).toEqual({ title: 'early' })
})

test('aborts on the caller signal and after 5 s', async () => {
  const ac = new AbortController()
  const hang = vi.fn((_u: string, o: RequestInit) => new Promise<Response>((_, rej) => o.signal!.addEventListener('abort', () => rej(new DOMException('x', 'AbortError')))))
  vi.stubGlobal('fetch', hang)
  vi.useFakeTimers()
  const slow = fetchSiteMeta('https://a.example', sig())
  await vi.advanceTimersByTimeAsync(5001)
  expect(await slow).toBeNull()
  const p = fetchSiteMeta('https://a.example', ac.signal)
  ac.abort()
  expect(await p).toBeNull()
  vi.useRealTimers()
})

test('follow: false sends redirect manual; an opaque redirect yields null', async () => {
  const f = stub(new Response(null, { status: 302 })) // browsers hand back an opaque redirect: not ok
  expect(await fetchSiteMeta('https://a.example', sig(), { follow: false })).toBeNull()
  expect(f).toHaveBeenCalledWith('https://a.example', expect.objectContaining({ redirect: 'manual' }))
})

test('decodes with the charset from content-type, utf-8 when unknown', async () => {
  const bytes = new Uint8Array([...new TextEncoder().encode('<title>caf'), 0xe9, ...new TextEncoder().encode('</title>')])
  stub(new Response(bytes, { headers: { 'content-type': 'text/html; charset=windows-1252' } }))
  expect((await fetchSiteMeta('https://a.example', sig()))?.title).toBe('café')
  stub(new Response(new TextEncoder().encode('<title>café</title>'), { headers: { 'content-type': 'text/html; charset=bogus-xyz' } }))
  expect((await fetchSiteMeta('https://a.example', sig()))?.title).toBe('café')
})
