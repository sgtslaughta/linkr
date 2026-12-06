import { describe, expect, it } from 'vitest'
import type { Link } from '../model/types'
import { loadBrands, resolveIcon } from './resolve'
import { loadSet } from './sets'

const mk = (url: string, icon?: string): Link => ({ id: 'l_00000000', url, title: 't', icon, added: '', updated: '' })

describe('auto icons with the logos set', () => {
  it('while logos load, a host shows its brand or letter, never a favicon request', async () => {
    await loadBrands()
    const p = loadSet('logos')
    expect(resolveIcon(mk('https://zzqq-unknown.test'), 'direct', true).kind).toBe('letter')
    await p
    expect(resolveIcon(mk('https://zzqq-unknown.test'), 'direct', true).kind).toBe('img')
  })
  it('prefers the full-colour logo, then the simple-icons brand', async () => {
    await loadSet('logos')
    expect(resolveIcon(mk('https://github.com/a/b'), 'direct', true)).toEqual({ kind: 'glyph', value: 'logos:github-icon' })
    expect(resolveIcon(mk('https://www.abbott.com'), 'none', true).kind).toBe('brand')
  })
  it('stored set ids draw as glyphs; malformed ones fall back', () => {
    expect(resolveIcon(mk('https://x.test', 'fun:fire'), 'direct', false)).toEqual({ kind: 'glyph', value: 'fun:fire' })
    expect(resolveIcon(mk('https://x.test', 'mono:github'), 'direct', false)).toEqual({ kind: 'glyph', value: 'mono:github' })
    expect(resolveIcon(mk('https://zzqq-unknown.test', 'fun:<b>'), 'direct', false).kind).toBe('letter')
  })
})
