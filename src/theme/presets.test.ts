import { beforeEach, describe, expect, it } from 'vitest'
import { emptyCollection } from '../model/types'
import { useLibrary } from '../store/library'
import { BUILTINS } from './builtins'
import { BUILTIN_PRESETS, applyPreset, makePreset, presetFromYaml, presetToYaml } from './presets'

const s = () => useLibrary.getState()

describe('presets', () => {
  beforeEach(() => s().load(emptyCollection()))

  it('has one builtin preset per theme', () => {
    expect(BUILTIN_PRESETS.map((p) => p.id).sort()).toEqual(Object.keys(BUILTINS).sort())
    for (const p of BUILTIN_PRESETS) expect(p.theme).toEqual({ base: p.id })
  })

  it('makePreset drops presets and local background', () => {
    const p = makePreset(
      { mode: 'dark', background: { kind: 'local', value: 'bg_x' }, presets: [BUILTIN_PRESETS[0]] },
      'index-grid',
      'Mine',
    )
    expect(p.id).toMatch(/^p_[0-9a-z]{8}$/)
    expect(p.theme).toEqual({ mode: 'dark', base: 'index-grid' })
  })

  it('round-trips through yaml except id', () => {
    const p = makePreset({ mode: 'light', tokens: { accent: '#ff0000' }, slots: { grid: 'faint' }, background: { kind: 'solid', value: '#111' } }, 'catalog-number', 'RT')
    const y = presetToYaml(p)
    expect(y.split('\n')[0]).toBe('# Linkr theme preset')
    const r = presetFromYaml(y)
    if (!r.ok) throw new Error(r.error)
    expect({ ...r.preset, id: '' }).toEqual({ ...p, id: '' })
    expect(r.preset.id).not.toBe(p.id)
    expect(r.preset.id).toMatch(/^p_/)
  })

  it('yaml errors report line', () => {
    const r = presetFromYaml('a: [')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('line')
  })

  it('rejects non-object roots and oversize input', () => {
    expect(presetFromYaml('- 1').ok).toBe(false)
    expect(presetFromYaml('hello').ok).toBe(false)
    expect(presetFromYaml('name: ' + 'a'.repeat(30000)).ok).toBe(false)
  })

  it('strips customCss unless allowed', () => {
    const y = "name: X\ntheme:\n  base: index-grid\n  customCss: 'a{}'\n"
    const r = presetFromYaml(y)
    if (!r.ok) throw new Error(r.error)
    expect(r.hadCss).toBe(true)
    expect(r.preset.theme.customCss).toBeUndefined()
    const r2 = presetFromYaml(y, { allowCss: true })
    if (!r2.ok) throw new Error(r2.error)
    expect(r2.preset.theme.customCss).toBe('a{}')
  })

  it('drops unsafe tokens, bad enums, local bg; unknown base falls back', () => {
    const y = [
      'name: X', 'theme:', '  base: nope', '  mode: neon',
      '  tokens: {accent: "url(http://x)", bg: "#fff", bogus: "#000"}',
      '  slots: {grid: wild, header: sign-band}',
      '  background: {kind: local, value: bg_1}',
    ].join('\n')
    const r = presetFromYaml(y)
    if (!r.ok) throw new Error(r.error)
    expect(r.preset.theme).toEqual({ base: 'catalog-number', tokens: { bg: '#fff' }, slots: { header: 'sign-band' } })
    expect(r.issues.length).toBeGreaterThan(3)
  })

  it('applyPreset is one undo step and keeps presets', () => {
    const user = makePreset({ mode: 'dark' }, 'index-grid', 'U')
    s().edit((d) => void (d.settings.theme = { base: 'construction-grid', presets: [user] }))
    const before = structuredClone(s().collection.settings.theme)
    s().edit((d) => applyPreset(d, user))
    expect(s().collection.settings.theme).toEqual({ mode: 'dark', base: user.id, presets: [user] })
    s().undo()
    expect(s().collection.settings.theme).toEqual(before)
  })
})
