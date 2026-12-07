import { checkBackground } from './background'
import { clampSurfaceAlpha } from './surfaceFloor'
import { BUILTINS, DEFAULT_THEME_ID } from './builtins'
import { normalizeThemeSettings } from './normalize'
import type { Tokens } from './tokens'
import type { ResolvedTheme, ThemeId, ThemeSettings } from './types'

export { normalizeThemeSettings } from './normalize'

export interface ResolveInput {
  settings: unknown
  device: ThemeSettings | null
  url: ThemeSettings | null
  systemDark: boolean
}

const isBuiltin = (b: string | undefined): b is ThemeId => b !== undefined && Object.hasOwn(BUILTINS, b)

/**
 * Precedence, later wins: built-in -> user preset (when base names one) -> settings -> device -> URL.
 * Every layer is sanitized first; anything invalid is dropped with an issue. Never throws.
 */
export function resolveTheme({ settings, device, url, systemDark }: ResolveInput): ResolvedTheme {
  const s = normalizeThemeSettings(settings, { library: true })
  const issues = [...s.issues]
  const presets = s.theme.presets ?? []
  // Device and URL may name the user's presets, never define them.
  const over = (raw: unknown) => {
    const obj = typeof raw === 'object' && raw !== null && !Array.isArray(raw)
    const n = normalizeThemeSettings(obj ? { ...raw, presets } : raw)
    issues.push(...n.issues)
    const rest = { ...n.theme }
    delete rest.presets
    delete rest.customCss
    return rest
  }
  const layers: ThemeSettings[] = [s.theme, over(device), over(url)]
  const base = layers.reduce<string | undefined>((b, l) => l.base ?? b, undefined)
  const preset = isBuiltin(base) ? undefined : presets.find((p) => p.id === base)
  if (preset) layers.unshift(preset.theme)
  const id: ThemeId = preset ? preset.theme.base : isBuiltin(base) ? base : DEFAULT_THEME_ID
  const def = BUILTINS[isBuiltin(id) ? id : DEFAULT_THEME_ID]

  const last = <K extends keyof ThemeSettings>(k: K): ThemeSettings[K] => layers.reduce<ThemeSettings[K]>((v, l) => l[k] ?? v, undefined)
  const want = last('mode') ?? 'system'
  const mode = want === 'system' ? (systemDark ? 'dark' : 'light') : want
  const tokens: Tokens = { ...def[mode] }
  for (const l of layers) Object.assign(tokens, l.tokens, l[mode])
  tokens.surfaceAlpha = clampSurfaceAlpha(tokens, issues)
  const bg = checkBackground(last('background') ?? { kind: 'none' })
  if (bg.issue) issues.push(bg.issue)

  return {
    id: def.id,
    mode,
    // a user preset is a custom theme: no title motion unless it (or the settings over it) opts in
    slots: Object.assign({ ...def.slots, ...(preset && { titleMotion: 'none' }) }, ...layers.map((l) => l.slots)),
    layout: Object.assign({ ...def.layout }, ...layers.map((l) => l.layout)),
    tokens,
    background: bg.bg,
    customCss: (preset ? [preset.theme, s.theme] : [s.theme]).reduce((c, l) => l.customCss ?? c, ''),
    issues,
  }
}
