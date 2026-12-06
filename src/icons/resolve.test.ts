import { beforeAll, describe, expect, it } from 'vitest'
import type { Link } from '../model/types'
import { ICON_DATA_MAX, isSafeIcon, loadBrands, resolveIcon } from './resolve'

const mk = (url: string, icon?: string): Link => ({
  id: 'l_00000000', url, title: 't', icon, added: '', updated: '',
})

beforeAll(loadBrands)

describe('resolveIcon', () => {
  it('simple: prefix gives brand', () => {
    expect(resolveIcon(mk('https://x.test', 'simple:github'), 'duckduckgo', true).kind).toBe('brand')
  })
  it('lucide: prefix gives lucide', () => {
    expect(resolveIcon(mk('https://x.test', 'lucide:book'), 'duckduckgo', true)).toEqual({ kind: 'lucide', name: 'book' })
  })
  it('emoji', () => {
    expect(resolveIcon(mk('https://x.test', '🎮'), 'duckduckgo', true)).toEqual({ kind: 'emoji', value: '🎮' })
  })
  it('data uri icon is img', () => {
    expect(resolveIcon(mk('https://x.test', 'data:image/png;base64,AA'), 'duckduckgo', false).kind).toBe('img')
  })
  it('brand by domain', () => {
    expect(resolveIcon(mk('https://github.com/a/b'), 'duckduckgo', true)).toMatchObject({ kind: 'brand', title: 'GitHub' })
  })
  it('hyphenated host label matches brand (stack-overflow -> stackoverflow)', () => {
    expect(resolveIcon(mk('https://meta.stack-overflow.com'), 'none', true).kind).toBe('brand')
  })
  it('unknown host online: favicon img, service img, letter', () => {
    const s = resolveIcon(mk('https://zzqq-unknown.test'), 'duckduckgo', true)
    expect(s).toMatchObject({ kind: 'img', src: 'https://zzqq-unknown.test/favicon.ico' })
    if (s.kind !== 'img') throw new Error()
    expect(s.fallback).toMatchObject({ kind: 'img', src: 'https://icons.duckduckgo.com/ip3/zzqq-unknown.test.ico' })
  })
  it('service direct: site favicon, then letter, no third party', () => {
    const s = resolveIcon(mk('https://zzqq-unknown.test'), 'direct', true)
    expect(s).toMatchObject({ kind: 'img', src: 'https://zzqq-unknown.test/favicon.ico' })
    if (s.kind !== 'img') throw new Error()
    expect(s.fallback.kind).toBe('letter')
  })
  it('direct keeps the link origin: scheme, port and www', () => {
    expect(resolveIcon(mk('http://zzqq-ci.corp:8080/job/x'), 'direct', true)).toMatchObject({ kind: 'img', src: 'http://zzqq-ci.corp:8080/favicon.ico' }) // not the Jenkins brand
    expect(resolveIcon(mk('https://www.zzqq-unknown.test/a'), 'direct', true)).toMatchObject({ kind: 'img', src: 'https://www.zzqq-unknown.test/favicon.ico' })
  })
  it('non-http links get no favicon request', () => {
    expect(resolveIcon(mk('ftp://zzqq-unknown.test/f'), 'direct', true).kind).toBe('letter')
  })
  it('service none: site favicon, then letter (never a third-party service)', () => {
    const s = resolveIcon(mk('https://zzqq-unknown.test'), 'none', true)
    if (s.kind !== 'img') throw new Error()
    expect(s.fallback.kind).toBe('letter')
  })
  it('google stays opt-in second source', () => {
    const s = resolveIcon(mk('https://zzqq-unknown.test'), 'google', true)
    if (s.kind !== 'img') throw new Error()
    expect(s.fallback).toMatchObject({ kind: 'img', src: expect.stringContaining('google.com/s2') })
  })
  it('http(s) or raster data: icons render as images, others fall back', () => {
    expect(resolveIcon(mk('https://x.test', 'https://x.test/i.png'), 'direct', false)).toMatchObject({ kind: 'img', src: 'https://x.test/i.png' })
    expect(resolveIcon(mk('https://x.test', 'http://x.test/i.png'), 'direct', false)).toMatchObject({ kind: 'img', src: 'http://x.test/i.png' })
    expect(resolveIcon(mk('https://x.test', 'data:image/png;base64,' + 'A'.repeat(20_000)), 'direct', false).kind).toBe('img')
    expect(resolveIcon(mk('https://zzqq-unknown.test', 'data:image/svg+xml,<svg/>'), 'direct', false).kind).toBe('letter')
    expect(resolveIcon(mk('https://zzqq-unknown.test', 'javascript:alert(1)'), 'direct', false).kind).toBe('letter')
  })
  it('offline unknown host is letter', () => {
    expect(resolveIcon(mk('https://zzqq-unknown.test'), 'duckduckgo', false)).toMatchObject({ kind: 'letter', letter: 'Z' })
  })
  it('same host same color', () => {
    const a = resolveIcon(mk('https://zzqq-unknown.test/a'), 'duckduckgo', false)
    const b = resolveIcon(mk('https://zzqq-unknown.test/b'), 'duckduckgo', false)
    expect(a).toEqual(b)
  })
})

describe('isSafeIcon', () => {
  const png = (n: number) => 'data:image/png;base64,' + 'A'.repeat(n)
  it('accepts http(s) and small raster data:', () => {
    for (const v of ['https://x.test/f.ico', 'http://jenkins.corp:8080/f.ico', png(100)]) expect(isSafeIcon(v), v).toBe(true)
  })
  it('rejects svg, script, blob, url breakouts, oversize data:', () => {
    for (const v of ['data:image/svg+xml;base64,AAAA', 'javascript:alert(1)', 'data:text/html;base64,AAAA', 'blob:https://x.test/1', 'https://x.test/a"b', 'https://x.test/a b', 'ftp://x.test/f.ico', png(ICON_DATA_MAX), ''])
      expect(isSafeIcon(v), v.slice(0, 30)).toBe(false)
  })
  it('maxData lifts the size cap for stored icons', () => {
    expect(isSafeIcon(png(ICON_DATA_MAX), Infinity)).toBe(true)
  })
})
