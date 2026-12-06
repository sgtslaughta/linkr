import { parseUrlParams } from '../urlParams'
import { applyTheme } from './apply'
import { normalizeThemeSettings, resolveTheme } from './resolve'
import type { ResolvedTheme, ThemeSettings } from './types'

const KEY = 'linkr:theme'

/** The inputs (not the output) of the last theme, so first paint re-resolves against today's system mode. */
export interface ThemeCache {
  settings: unknown
  device: ThemeSettings | null
}

export function readThemeCache(): ThemeCache | null {
  try {
    const c: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (typeof c !== 'object' || c === null || Array.isArray(c)) return null
    const { settings, device } = c as Record<string, unknown>
    // Untrusted: resolveTheme normalizes both layers.
    return { settings, device: typeof device === 'object' && device !== null ? (device as ThemeSettings) : null }
  } catch {
    return null
  }
}

const LAYERS = ['tokens', 'light', 'dark', 'slots', 'layout'] as const

/**
 * Only what first paint needs, sanitized: no customCss, no presets (the active one is flattened in),
 * no image backgrounds. localStorage outlives the library, so nothing executable or bulky goes there.
 */
function firstPaintLayer(raw: unknown, presetsOf?: ThemeSettings): ThemeSettings {
  const t = normalizeThemeSettings(presetsOf ? { ...(raw as object), presets: presetsOf.presets } : raw).theme
  const preset = t.presets?.find((p) => p.id === t.base)
  const out: Record<string, unknown> = { ...t }
  if (preset) {
    const p = preset.theme
    out.base = p.base
    out.mode = t.mode ?? p.mode
    for (const k of LAYERS) if (p[k] || t[k]) out[k] = { ...p[k], ...t[k] }
  }
  delete out.presets
  delete out.customCss
  const bg = out.background as ThemeSettings['background']
  if (bg?.kind === 'image') delete out.background
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k]
  return out as ThemeSettings
}

export function writeThemeCache({ settings, device }: ThemeCache): void {
  const s = normalizeThemeSettings(settings).theme
  const c = { settings: firstPaintLayer(s), device: device ? firstPaintLayer(device, s) : null }
  try {
    localStorage.setItem(KEY, JSON.stringify(c))
  } catch {
    // full or blocked: drop the stale copy; the next load starts from defaults
    try {
      localStorage.removeItem(KEY)
    } catch {
      // storage unavailable
    }
  }
}

export const systemDark = (): boolean => !window.matchMedia?.('(prefers-color-scheme: light)').matches

/** Before first render: resolve the cached inputs (else defaults) + URL + current system mode, and apply. */
export function replayTheme(): ResolvedTheme {
  try {
    for (const k of ['linkr:theme-css', 'linkr:theme-attrs']) localStorage.removeItem(k) // pre-release cache keys
  } catch {
    // storage unavailable
  }
  const c = readThemeCache() ?? { settings: {}, device: null }
  // customCss only ever comes from the loaded library, never from the cache.
  const t = { ...resolveTheme({ ...c, url: parseUrlParams(window.location.search).theme, systemDark: systemDark() }), customCss: '' }
  applyTheme(t)
  return t
}
