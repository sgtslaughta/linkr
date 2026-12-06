import { expect, test } from 'vitest'
import { BUILTINS } from './builtins'
import { familyThemes } from './fonts'
import { normalizeThemeSettings } from './normalize'
import { resolveTheme } from './resolve'

test('weight token: 400–700 in steps of 100; built-ins keep the current body weight', () => {
  const n = normalizeThemeSettings({ tokens: { weight: '600' }, light: { weight: 650 }, dark: { weight: '800' } })
  expect(n.theme.tokens).toEqual({ weight: '600' })
  expect(n.issues).toEqual(['Unsafe value for weight', 'Unsafe value for weight'])
  for (const t of Object.values(BUILTINS)) for (const m of ['light', 'dark'] as const) expect(t[m].weight).toBe('500')
})

test('a local background in the library is kept for the device that has it, with an issue', () => {
  const r = resolveTheme({ settings: { background: { kind: 'local', value: 'bg_abcdefgh' } }, device: null, url: null, systemDark: true })
  expect(r.background).toEqual({ kind: 'local', value: 'bg_abcdefgh' })
  expect(r.issues).toContain('background: a device-only image is saved in the library; other devices show none')
  // the device layer is where it belongs: no issue
  const d = resolveTheme({ settings: {}, device: { background: { kind: 'local', value: 'bg_abcdefgh' } }, url: null, systemDark: true })
  expect(d.issues).toEqual([])
})

test('bundled families map to the theme that loads them', () => {
  expect(familyThemes("'Archivo Black', system-ui")).toEqual(['index-grid'])
  expect(familyThemes("'Hanken Grotesk', sans-serif")).toEqual(['terminal-yellow'])
  expect(familyThemes("'Rethink Sans'")).toEqual(['construction-grid'])
  expect(familyThemes('Georgia, serif')).toEqual([])
})
