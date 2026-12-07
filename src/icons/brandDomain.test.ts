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
  it('generic labels never match', () => {
    for (const h of ['www', 'app', 'docs', 'play', 'co']) {
      expect(icon(`https://${h}.zzqq-unknown.test/`).kind).toBe('img')
    }
  })
})
