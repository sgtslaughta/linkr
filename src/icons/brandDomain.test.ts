import { beforeAll, describe, expect, it } from 'vitest'
import type { Link } from '../model/types'
import { loadBrands, resolveIcon } from './resolve'
import { loadLogoIndex } from './sets'

const mk = (url: string): Link => ({ id: 'l_00000000', url, title: 't', added: '', updated: '' })
const icon = (url: string) => resolveIcon(mk(url), 'direct', true)

beforeAll(async () => {
  await loadBrands()
  await loadLogoIndex()
})

describe('brand and logo by parent domain', () => {
  it('play.rust-lang.org gets the Rust logo over the Rust brand', () => {
    expect(icon('https://play.rust-lang.org/')).toMatchObject({
      kind: 'glyph', value: 'logos:rust', fallback: { kind: 'brand', title: 'Rust' },
    })
  })
  it('docs.github.com gets GitHub', () => {
    expect(icon('https://docs.github.com/en')).toMatchObject({ kind: 'glyph', fallback: { kind: 'brand', title: 'GitHub' } })
  })
  it('random.example.com has no brand', () => {
    expect(icon('https://random.example.com/').kind).toBe('img')
  })
  it('generic subdomain labels that are real brand slugs never match', () => {
    for (const h of ['go', 'git', 'org', 'dev', 'www', 'app', 'play', 'docs']) {
      expect(icon(`https://${h}.zzqq-unknown.xyz/`).kind).toBe('img')
    }
  })
  it('two-part public suffixes are not mistaken for a brand (Go, Org)', () => {
    for (const h of ['zzqq.go.jp', 'zzqq.go.kr', 'zzqq.go.id', 'zzqq.go.th', 'zzqq.org.uk', 'zzqq.org.au', 'zzqq.org.au', 'zzqq.co.uk']) {
      expect([h, icon(`https://${h}/`).kind]).toEqual([h, 'img'])
    }
  })
  it('the parent domain wins over a subdomain label', () => {
    expect(icon('https://rust.github.com/').kind).toBe('glyph')
    expect(icon('https://rust.github.com/')).toMatchObject({ fallback: { kind: 'brand', title: 'GitHub' } })
  })
})
