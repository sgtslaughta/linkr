import { parse, stringify } from 'yaml'
import type { Collection } from '../model/types'
import { newId } from '../model/ids'
import { BUILTINS } from './builtins'
import { normalizeThemeSettings, stripCtl } from './normalize'
import type { Preset, ThemeId, ThemeSettings } from './types'

export const MAX_PRESET_BYTES = 20 * 1024
const HEADER = '# Linkr theme preset'

export const BUILTIN_PRESETS: Preset[] = (Object.values(BUILTINS)).map((t) => ({
  id: t.id, name: t.name, theme: { base: t.id },
}))

/** Snapshot of current theme (minus presets; local backgrounds are device-bound, so dropped). */
export function makePreset(current: ThemeSettings, resolvedBase: ThemeId, name: string): Preset {
  const { presets: _presets, ...rest } = structuredClone(current)
  void _presets
  const theme = { ...rest, base: resolvedBase }
  if (theme.background?.kind === 'local') delete theme.background
  return { id: newId('preset'), name, theme }
}

export function presetToYaml(p: Preset): string {
  return `${HEADER}\n${stringify({ name: p.name, theme: p.theme })}`
}

export function applyPreset(draft: Collection, p: Preset): void {
  const { presets, mode } = draft.settings.theme
  const next: ThemeSettings = { ...structuredClone(p.theme), base: p.id }
  if (next.mode === undefined && mode !== undefined) next.mode = mode
  if (presets !== undefined) next.presets = presets
  draft.settings.theme = next
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export type PresetParse =
  | { ok: true; preset: Preset; hadCss: boolean; issues: string[] }
  | { ok: false; error: string }

/** Untrusted input: never throws. customCss is dropped unless `allowCss` (after user consent). */
export function presetFromYaml(text: string, opts: { allowCss?: boolean } = {}): PresetParse {
  if (typeof text !== 'string' || new Blob([text]).size > MAX_PRESET_BYTES) return { ok: false, error: 'Preset is too large (max 20 KB)' }
  let raw: unknown
  try {
    raw = parse(text, { maxAliasCount: 10 })
  } catch (e) {
    const err = e as { message?: string; linePos?: { line: number }[] }
    const line = err.linePos?.[0]?.line
    const msg = err.message ?? 'Invalid YAML'
    return { ok: false, error: line !== undefined && !/line/i.test(msg) ? `${msg} (line ${line})` : msg }
  }
  if (!isObj(raw)) return { ok: false, error: 'Preset must be a YAML map with name and theme' }
  const { theme, issues } = normalizeThemeSettings(raw.theme, { imported: true, preset: true })
  const clean = typeof raw.name === 'string' ? stripCtl(raw.name).trim().slice(0, 80) : ''
  const hadCss = typeof theme.customCss === 'string' && theme.customCss.trim() !== ''
  if (!opts.allowCss || !hadCss) delete theme.customCss
  return { ok: true, preset: { id: newId('preset'), name: clean || 'Imported preset', theme: theme as Preset['theme'] }, hadCss, issues }
}
