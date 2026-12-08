import { afterEach, expect, test, vi } from 'vitest'
import type { Link } from '../model/types'
import { lookupAll, needsFill, propose } from './fillMissing'

afterEach(() => vi.unstubAllGlobals())
const link = (id: string, o: Partial<Link> = {}): Link => ({ id, url: `https://${id}.example/page`, title: 'Has title', desc: 'Has desc', added: '', updated: '', ...o }) as Link
const html = (t: string, d = '') => new Response(`<title>${t}</title>${d ? `<meta name="description" content="${d}">` : ''}`, { headers: { 'content-type': 'text/html' } })

test('needsFill: empty or url-equal title, or no description', () => {
  expect(needsFill(link('a'))).toBe(false)
  expect(needsFill(link('a', { title: '' }))).toBe(true)
  expect(needsFill(link('a', { title: 'https://a.example/page' }))).toBe(true)
  expect(needsFill(link('a', { desc: undefined }))).toBe(true)
  expect(needsFill(link('a', { desc: '  ' }))).toBe(true)
})

test('propose: page data wins; the URL fallback only fills an EMPTY title', () => {
  expect(propose(link('a', { title: '', desc: '' }), { title: 'T', description: 'D' })).toMatchObject({ title: 'T', desc: 'D' })
  expect(propose(link('a', { title: '' }), null)).toMatchObject({ title: 'a.example › page' })
  expect(propose(link('a', { title: 'https://a.example/page' }), null)).toBeNull()
  expect(propose(link('a', { desc: '' }), { title: 'Other', description: 'D' })).toMatchObject({ title: undefined, desc: 'D' })
  expect(propose(link('a'), { title: 'T', description: 'D' })).toBeNull()
})

test('lookupAll: at most 4 at a time, progress, library order', async () => {
  let live = 0
  let peak = 0
  vi.stubGlobal('fetch', async (u: string) => {
    peak = Math.max(peak, ++live)
    await new Promise((r) => setTimeout(r, 5))
    live--
    return html(`T ${u}`)
  })
  const links = Array.from({ length: 10 }, (_, i) => link(`l${i}`, { title: '' }))
  const seen: number[] = []
  const r = await lookupAll(links, new AbortController().signal, (n) => seen.push(n))
  expect(peak).toBe(4)
  expect(seen).toHaveLength(10)
  expect(seen.at(-1)).toBe(10)
  expect(r.map((p) => p.id)).toEqual(links.map((l) => l.id))
})

test('lookupAll: abort stops early and keeps what was found', async () => {
  const ac = new AbortController()
  vi.stubGlobal('fetch', async () => {
    ac.abort()
    return html('T')
  })
  const r = await lookupAll(Array.from({ length: 20 }, (_, i) => link(`l${i}`, { title: '' })), ac.signal, () => {})
  expect(r.length).toBeLessThan(20)
})

test('lookupAll never follows redirects', async () => {
  const f = vi.fn(async () => html('T'))
  vi.stubGlobal('fetch', f)
  await lookupAll([link('a', { title: '' })], new AbortController().signal, () => {})
  expect(f).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ redirect: 'manual' }))
})
