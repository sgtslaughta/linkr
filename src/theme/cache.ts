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

/** Stores the normalized settings layer; image data stays out (up to 2 MB, and not needed for first paint). */
export function writeThemeCache({ settings, device }: ThemeCache): void {
  const theme = normalizeThemeSettings(settings).theme
  if (theme.background?.kind === 'image') delete theme.background
  try {
    localStorage.setItem(KEY, JSON.stringify({ settings: theme, device }))
  } catch {
    // full or blocked: the next load starts from the CSS fallback
  }
}

export const systemDark = (): boolean => !window.matchMedia?.('(prefers-color-scheme: light)').matches

/** Before first render: resolve the cached inputs (else defaults) + URL + current system mode, and apply. */
export function replayTheme(): ResolvedTheme {
  const c = readThemeCache() ?? { settings: {}, device: null }
  const t = resolveTheme({ ...c, url: parseUrlParams(window.location.search).theme, systemDark: systemDark() })
  applyTheme(t)
  return t
}
