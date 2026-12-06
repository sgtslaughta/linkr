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

/** Nothing executable or bulky goes to localStorage (it outlives the library): no customCss, no image data. */
function strip<T extends ThemeSettings>(t: T): T {
  const out = { ...t }
  delete out.customCss
  delete out.presets
  if (out.background?.kind === 'image') delete out.background
  return out
}

/**
 * The normalized inputs resolveTheme needs for first paint: settings, device, and only the presets their
 * base names (so resolveTheme applies its usual precedence to them), all stripped.
 */
export function writeThemeCache({ settings, device }: ThemeCache): void {
  const s = normalizeThemeSettings(settings).theme
  const d = device ? normalizeThemeSettings({ ...device, presets: s.presets }).theme : null
  const used = (s.presets ?? []).filter((p) => p.id === s.base || p.id === d?.base).map((p) => ({ ...p, theme: strip(p.theme) }))
  const c = { settings: used.length ? { ...strip(s), presets: used } : strip(s), device: d && strip(d) }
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
