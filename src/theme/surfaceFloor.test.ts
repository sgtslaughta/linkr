import { describe, expect, it } from 'vitest'
import { BUILTINS } from './builtins'
import { contrast, mixOver } from './contrast'
import { resolveTheme } from './resolve'
import { clampSurfaceAlpha, surfaceFloor } from './surfaceFloor'
import type { ThemeId } from './types'

const ids = Object.keys(BUILTINS) as ThemeId[]
const pairs = ids.flatMap((id) => (['light', 'dark'] as const).map((mode) => [id, mode] as const))

describe('surfaceFloor', () => {
  it.each(pairs)('%s %s: a floor in (0, 1] where every ratio passes over white and black', (id, mode) => {
    const t = BUILTINS[id][mode]
    const f = surfaceFloor(t)
    expect(f).toBeGreaterThan(0)
    expect(f).toBeLessThanOrEqual(1) // index-grid dark: --line-3 is 3.04:1 at alpha 1, so it stays opaque
    expect(Math.round(f * 100)).toBe(f * 100)
    for (const x of ['#ffffff', '#000000']) {
      const panel = mixOver(t.surface, x, f)!
      const nav = mixOver(t.nav, x, f)!
      expect(contrast(t.fg, panel), `fg ${x}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.fg3, panel), `fg3 ${x}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(t.focus, panel), `focus ${x}`).toBeGreaterThanOrEqual(3)
      expect(contrast(t.line3, panel), `line3 ${x}`).toBeGreaterThanOrEqual(3)
      expect(contrast(t.onNav, nav), `onNav ${x}`).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('is 1 for unparsable surfaces', () => {
    expect(surfaceFloor({ ...BUILTINS['catalog-number'].dark, surface: 'hsl(0 0% 0%)' })).toBe(1)
  })
})

describe('clampSurfaceAlpha', () => {
  const t = BUILTINS['catalog-number'].dark
  it('raises a low request to the floor with an issue; leaves higher values alone', () => {
    const f = surfaceFloor(t)
    const issues: string[] = []
    expect(clampSurfaceAlpha({ ...t, surfaceAlpha: '0.1' }, issues)).toBe(String(f))
    expect(issues).toEqual([`Surface transparency limited to ${Math.round((1 - f) * 100)}% so text stays readable`])
    expect(clampSurfaceAlpha({ ...t, surfaceAlpha: '1' }, issues)).toBe('1')
    expect(clampSurfaceAlpha({ ...t, surfaceAlpha: '0.99' }, issues)).toBe('0.99')
    expect(issues).toHaveLength(1)
    expect(clampSurfaceAlpha({ ...t, surfaceAlpha: 'x' }, issues)).toBe('1')
  })
  it('resolveTheme applies it per resolved theme and mode; defaults stay 1 / 0px', () => {
    const r = (settings: object) => resolveTheme({ settings, device: null, url: null, systemDark: true })
    expect([r({}).tokens.surfaceAlpha, r({}).tokens.surfaceBlur]).toEqual(['1', '0px'])
    const ty = r({ base: 'terminal-yellow', mode: 'light', tokens: { surfaceAlpha: '0.1' } })
    expect(ty.tokens.surfaceAlpha).toBe(String(surfaceFloor(BUILTINS['terminal-yellow'].light)))
    expect(ty.issues.some((i) => i.startsWith('Surface transparency limited to'))).toBe(true)
  })
})
