import { describe, expect, it } from 'vitest'
import type { Link } from '../model/types'
import { loadBrands, resolveIcon } from './resolve'
import { loadLogoIndex, setStatus } from './sets'

const mk = (url: string, icon?: string): Link => ({ id: 'l_00000000', url, title: 't', icon, added: '', updated: '' })

describe('auto icons with the logos set', () => {
  it('favicons never wait for logos: before the index lands a host gets its favicon', async () => {
    await loadBrands()
    expect(resolveIcon(mk('https://github.com/a'), 'direct', true)).toMatchObject({ kind: 'brand' })
    expect(resolveIcon(mk('https://zzqq-unknown.test'), 'direct', true).kind).toBe('img')
  })
  it('prefers the full-colour logo (falling back to the brand chain), only via the small index', async () => {
    await loadLogoIndex()
    expect(setStatus('logos')).toBe('idle') // the 9 MB chunk is not needed to choose a logo
    expect(resolveIcon(mk('https://github.com/a/b'), 'direct', true)).toMatchObject({
      kind: 'glyph', value: 'logos:github-icon', fallback: { kind: 'brand', title: 'GitHub' },
    })
    expect(resolveIcon(mk('https://www.abbott.com'), 'none', true).kind).toBe('brand')
  })
  it('stored set ids draw as glyphs with the normal chain as fallback; malformed ones fall back', () => {
    expect(resolveIcon(mk('https://zzqq-unknown.test', 'fun:fire'), 'direct', true)).toMatchObject({
      kind: 'glyph', value: 'fun:fire', fallback: { kind: 'img', src: 'https://zzqq-unknown.test/favicon.ico' },
    })
    expect(resolveIcon(mk('https://x.test', 'MONO:github'), 'direct', false)).toMatchObject({ kind: 'glyph', value: 'mono:github' })
    expect(resolveIcon(mk('https://zzqq-unknown.test', 'fun:<b>'), 'direct', false).kind).toBe('letter')
  })
})
