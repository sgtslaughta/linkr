import { describe, expect, it } from 'vitest'
import { isGlyphId } from './glyphId'

describe('isGlyphId', () => {
  it('accepts bundled set ids', () => {
    for (const v of ['lucide:book-open', 'simple:github', 'simple:dotnet', 'mono:github', 'logos:github-icon', 'fun:fire', 'simple:GitHub'])
      expect(isGlyphId(v), v).toBe(true)
  })
  it('refuses markup, urls and unknown sets', () => {
    for (const v of ['logos:', 'fun:<svg>', 'logos:a"b', 'fun:../x', 'evil:x', 'logos:a b', 'https://x', 'fun:' + 'a'.repeat(80)])
      expect(isGlyphId(v), v).toBe(false)
  })
})
