import { describe, expect, it, test } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { cleanShareUrl, navigate, parseRoute, sanitizeDraft, useRoute } from './route'

const p = (search: string, hash = '') => parseRoute({ search, hash })

describe('parseRoute', () => {
  it('go from ?go=', () => {
    expect(p('?go=gh')).toEqual({ kind: 'go', q: 'gh' })
    expect(p('?go=gh+issues')).toEqual({ kind: 'go', q: 'gh issues' })
  })
  it('?go= wins over hash', () => {
    expect(p('?go=a', '#/setup')).toEqual({ kind: 'go', q: 'a' })
  })
  it('go from hash, setup, home', () => {
    expect(p('', '#/go?q=rs')).toEqual({ kind: 'go', q: 'rs' })
    expect(p('', '#/setup')).toEqual({ kind: 'setup' })
    expect(p('', '#/help')).toEqual({ kind: 'help', topic: '' })
    expect(p('', '#/help/how-it-works')).toEqual({ kind: 'help', topic: 'how-it-works' })
    expect(p('', '#/help/views?page')).toEqual({ kind: 'help', topic: 'views', page: true })
    expect(p('', '#/help?page')).toEqual({ kind: 'help', topic: '' })
    expect(p('', '#/settings')).toEqual({ kind: 'settings', section: '' })
    expect(p('', '#/settings/storage')).toEqual({ kind: 'settings', section: 'storage' })
    expect(p('', '#/settings/../x')).toEqual({ kind: 'home' })
    expect(p('', '#/whatever')).toEqual({ kind: 'home' })
    expect(p('')).toEqual({ kind: 'home' })
  })
  it('add draft', () => {
    const r = p('', '#/add?url=https%3A%2F%2Fa.com&title=A&preview=https%3A%2F%2Fa.com%2Fp.png')
    expect(r).toMatchObject({
      kind: 'add',
      draft: { url: 'https://a.com', title: 'A', preview: 'https://a.com/p.png', rejected: false },
    })
  })
  it('rejects unsafe urls', () => {
    const r = p('', '#/add?url=javascript%3Aalert(1)&preview=data%3Aimage%2Fpng%3Bbase64%2CAA&icon=javascript%3Ax')
    expect(r).toMatchObject({ kind: 'add', draft: { url: '', rejected: true, preview: '', icon: '' } })
  })
  it('icon: same-origin http(s) or small raster data: only', () => {
    const icon = (v: string) => {
      const r = p('', '#/add?' + new URLSearchParams({ url: 'https://a.com', icon: v }))
      return r.kind === 'add' ? r.draft.icon : null
    }
    const png = 'data:image/png;base64,iVBORw0KGgo+/='
    expect(icon(png)).toBe(png)
    expect(icon('https://a.com/f.ico')).toBe('https://a.com/f.ico')
    expect(icon('http://a.com:8080/f.ico')).toBe('') // other origin: the port differs
    expect(icon('https://evil.test/f.ico')).toBe('')
    const http = (v: string) => {
      const r = p('', '#/add?' + new URLSearchParams({ url: 'http://ci.corp:8080/job', icon: v }))
      return r.kind === 'add' ? r.draft.icon : null
    }
    expect(http('http://ci.corp:8080/f.ico')).toBe('http://ci.corp:8080/f.ico')
    expect(http('https://cdn.x.test/f.ico')).toBe('')
    expect(p('', '#/add?' + new URLSearchParams({ url: 'javascript:x', icon: 'https://a.com/f.ico' }))).toMatchObject({ draft: { icon: '' } })
    expect(icon('data:image/svg+xml;base64,PHN2Zz4=')).toBe('')
    expect(icon('data:text/html;base64,PHNjcmlwdD4=')).toBe('')
    expect(icon('data:image/png;base64,' + 'A'.repeat(20_000))).toBe('')
  })
  it('limits and strips title', () => {
    const long = p('', `#/add?url=https%3A%2F%2Fa.com&title=${'x'.repeat(400)}`)
    expect(long.kind === 'add' && long.draft.title.length).toBe(300)
    const ctl = p('', '#/add?url=https%3A%2F%2Fa.com&title=a%07b&desc=c%00d')
    expect(ctl.kind === 'add' && ctl.draft.title).toBe('ab')
    expect(ctl.kind === 'add' && ctl.draft.desc).toBe('cd')
  })
  it('url from text', () => {
    const r = p('', '#/add?text=Look%20https%3A%2F%2Fs.example%2Fx')
    expect(r.kind === 'add' && r.draft.url).toBe('https://s.example/x')
  })
})

describe('parsing robustness', () => {
  it('keeps a second ? inside nested url', () => {
    const r = p('', '#/add?url=https://a.com/p?id=1&title=A')
    expect(r.kind === 'add' && r.draft.url).toBe('https://a.com/p?id=1')
    expect(r.kind === 'add' && r.draft.title).toBe('A')
  })
  it('strips trailing punctuation from text urls', () => {
    const r = p('', '#/add?text=see%20(https%3A%2F%2Fs.example%2Fx).')
    expect(r.kind === 'add' && r.draft.url).toBe('https://s.example/x')
  })
  it('keeps balanced parens, strips wrapping ones', () => {
    const w = p('', '#/add?text=' + encodeURIComponent('read https://en.wikipedia.org/wiki/Foo_(bar).'))
    expect(w.kind === 'add' && w.draft.url).toBe('https://en.wikipedia.org/wiki/Foo_(bar)')
    const x = p('', '#/add?text=' + encodeURIComponent('(https://x.com/a).'))
    expect(x.kind === 'add' && x.draft.url).toBe('https://x.com/a')
  })
  it('cleans go q', () => {
    expect(p('?go=a%07b')).toEqual({ kind: 'go', q: 'ab' })
    expect(p('', '#/go?q=a%E2%80%AEb')).toEqual({ kind: 'go', q: 'ab' })
  })
  it('caps url and q, no split surrogate', () => {
    const q = p(`?go=${'😀'.repeat(200)}`)
    expect(q.kind === 'go' && q.q.length).toBe(256)
    const odd = p(`?go=a${'😀'.repeat(200)}`)
    expect(odd.kind === 'go' && odd.q.length).toBe(255)
    const u = p('', `#/add?url=https://a.com/${'x'.repeat(3000)}`)
    expect(u.kind === 'add' && u.draft.url.length).toBe(2048)
  })
  it('strips C1 and bidi controls', () => {
    const r = p('', '#/add?url=https%3A%2F%2Fa.com&title=a%C2%85b%E2%80%AEc')
    expect(r.kind === 'add' && r.draft.title).toBe('abc')
  })
})

describe('navigate and useRoute', () => {
  it('navigate drops ?go= so the hash wins', () => {
    history.replaceState(null, '', '/?go=gh')
    navigate('#/setup')
    expect(location.search).toBe('')
    expect(parseRoute(location)).toEqual({ kind: 'setup' })
  })
  it('useRoute is stable until the location changes', () => {
    history.replaceState(null, '', '/#/setup')
    const { result, rerender } = renderHook(() => useRoute())
    const first = result.current
    rerender()
    expect(result.current).toBe(first)
    act(() => {
      location.hash = '#/'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(result.current).not.toBe(first)
    expect(result.current).toEqual({ kind: 'home' })
  })
})

test('long trailing closers in text stay fast (cap before trim)', () => {
  const text = 'https://x.com/a' + ')'.repeat(200_000)
  const t = performance.now()
  sanitizeDraft(new URLSearchParams({ text }))
  if (process.env.PERF) expect(performance.now() - t).toBeLessThan(500)
})

test('share target: /add reads the query string when the hash has none', () => {
  const r = parseRoute({ search: '?title=T&url=https%3A%2F%2Fa.com%2F', hash: '#/add' })
  expect(r).toMatchObject({ kind: 'add', draft: { title: 'T', url: 'https://a.com/' } })
})

test('share target: cleanShareUrl moves the query into the hash', () => {
  history.replaceState(null, '', '/?title=T&url=https%3A%2F%2Fa.com%2F#/add')
  cleanShareUrl()
  expect(location.search).toBe('')
  expect(location.hash).toBe('#/add?title=T&url=https%3A%2F%2Fa.com%2F')
  expect(parseRoute(location)).toMatchObject({ kind: 'add', draft: { url: 'https://a.com/' } })
  history.replaceState(null, '', '/')
})
