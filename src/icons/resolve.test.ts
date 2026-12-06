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
  it('service none: no requests at all', () => {
    expect(resolveIcon(mk('https://zzqq-unknown.test'), 'none', true).kind).toBe('letter')
  })
  it('google stays opt-in second source', () => {
    const s = resolveIcon(mk('https://zzqq-unknown.test'), 'google', true)
    if (s.kind !== 'img') throw new Error()
    expect(s.fallback).toMatchObject({ kind: 'img', src: expect.stringContaining('google.com/s2') })
  })
  it('only https or raster data: icons render as images', () => {
    expect(resolveIcon(mk('https://x.test', 'https://x.test/i.png'), 'direct', false)).toMatchObject({ kind: 'img', src: 'https://x.test/i.png' })
    expect(resolveIcon(mk('https://zzqq-unknown.test', 'http://x.test/i.png'), 'direct', false).kind).toBe('letter')
    expect(resolveIcon(mk('https://zzqq-unknown.test', 'data:image/svg+xml,<svg/>'), 'direct', false).kind).toBe('letter')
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
  it('accepts https and small raster data:', () => {
    expect(isSafeIcon('https://x.test/f.ico')).toBe(true)
    expect(isSafeIcon(png(100))).toBe(true)
  })
  it('rejects http, svg, script, oversize data:', () => {
    for (const v of ['http://x.test/f.ico', 'data:image/svg+xml;base64,AAAA', 'javascript:alert(1)', 'data:text/html;base64,AAAA', png(ICON_DATA_MAX), ''])
      expect(isSafeIcon(v), v.slice(0, 30)).toBe(false)
  })
})
