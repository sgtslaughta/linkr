import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Link } from '../model/types'
import { clearIconMisses, clearMiss, isMissed, recordMiss } from './iconMiss'
import { loadBrands, resolveIcon } from './resolve'

const KEY = 'linkr:icon-miss'
const DAY = 86_400_000
const mk = (url: string): Link => ({ id: 'l_00000000', url, title: 't', added: '', updated: '' })
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(1_700_000_000_000)
  localStorage.clear()
})
afterEach(() => vi.useRealTimers())

describe('icon miss store', () => {
  it('records a failure under linkr:icon-miss and reports it', () => {
    recordMiss('a.test')
    expect(stored()).toEqual({ 'a.test': Date.now() })
    expect(isMissed('a.test')).toBe(true)
    expect(isMissed('b.test')).toBe(false)
  })
  it('expires after 30 days', () => {
    recordMiss('a.test')
    vi.setSystemTime(Date.now() + 29 * DAY)
    expect(isMissed('a.test')).toBe(true)
    vi.setSystemTime(Date.now() + 2 * DAY)
    expect(isMissed('a.test')).toBe(false)
  })
  it('success clears one host; clearIconMisses clears all', () => {
    recordMiss('a.test')
    recordMiss('b.test')
    clearMiss('a.test')
    expect(isMissed('a.test')).toBe(false)
    expect(isMissed('b.test')).toBe(true)
    clearIconMisses()
    expect(isMissed('b.test')).toBe(false)
    expect(localStorage.getItem(KEY)).toBeNull()
  })
  it.each(['{nope', '[1,2]', '"x"', 'null', '{"a.test":"x","b.test":null,"c.test":-1}'])('ignores bad JSON %s', (raw) => {
    localStorage.setItem(KEY, raw)
    expect(isMissed('a.test')).toBe(false)
    expect(isMissed('c.test')).toBe(false)
    recordMiss('d.test')
    expect(stored()).toEqual({ 'd.test': Date.now() })
  })
  it('stored __proto__ / constructor keys are inert', () => {
    localStorage.setItem(KEY, `{"__proto__":${Date.now()},"constructor":${Date.now()}}`)
    expect(isMissed('toString')).toBe(false)
    expect(isMissed('other.test')).toBe(false)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    recordMiss('d.test')
    expect(isMissed('d.test')).toBe(true)
  })
  it('keeps the 2000 newest entries', () => {
    const t0 = Date.now()
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`h${i}.test`, t0 - 10_000 + i]))))
    for (let i = 0; i < 3; i++) recordMiss(`new${i}.test`)
    expect(Object.keys(stored())).toHaveLength(2000)
    expect(isMissed('h0.test')).toBe(false) // oldest dropped
    expect(isMissed('h2.test')).toBe(false)
    expect(isMissed('h3.test')).toBe(true)
    expect(isMissed('new2.test')).toBe(true)
  })
  it('does not throw when storage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
    expect(() => recordMiss('a.test')).not.toThrow()
    spy.mockRestore()
  })
})

describe('resolveIcon with misses', () => {
  beforeEach(() => loadBrands())
  it('skips the favicon request for a missed host, going to the service then letter', () => {
    const l = mk('https://zzqq-unknown.test/x')
    expect(resolveIcon(l, 'direct', true)).toMatchObject({ kind: 'img', miss: 'zzqq-unknown.test' })
    recordMiss('zzqq-unknown.test')
    expect(resolveIcon(l, 'direct', true).kind).toBe('letter')
    expect(resolveIcon(l, 'duckduckgo', true)).toMatchObject({ kind: 'img', src: expect.stringContaining('icons.duckduckgo.com') })
  })
  it('a missed service is skipped independently of the favicon', () => {
    const l = mk('https://zzqq-unknown.test/x')
    recordMiss('duckduckgo:zzqq-unknown.test')
    const s = resolveIcon(l, 'duckduckgo', true)
    expect(s).toMatchObject({ kind: 'img', src: 'https://zzqq-unknown.test/favicon.ico' })
    if (s.kind !== 'img') throw new Error()
    expect(s.fallback.kind).toBe('letter')
  })
  it('expired misses are requested again; a success restores the favicon', () => {
    const l = mk('https://zzqq-unknown.test/x')
    recordMiss('zzqq-unknown.test')
    vi.setSystemTime(Date.now() + 31 * DAY)
    expect(resolveIcon(l, 'direct', true).kind).toBe('img')
    recordMiss('zzqq-unknown.test')
    clearMiss('zzqq-unknown.test')
    expect(resolveIcon(l, 'direct', true).kind).toBe('img')
  })
})
