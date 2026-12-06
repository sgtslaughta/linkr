import { parse, stringify } from 'yaml'
import type { Collection } from '../model/types'
import { newId } from '../model/ids'
import { BUILTINS, DEFAULT_THEME_ID } from './builtins'
import { TOKEN_KEYS, isSafeTokenValue } from './tokens'
import type { Background, Layout, Mode, Preset, ThemeId, ThemeSettings, ThemeSlots } from './types'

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
  const next: Record<string, unknown> = { ...structuredClone(p.theme), base: p.id }
  if (next.mode === undefined && mode !== undefined) next.mode = mode
  if (presets !== undefined) next.presets = presets
  draft.settings.theme = next
}

const has = (o: object, k: string): boolean => Object.hasOwn(o, k)
// eslint-disable-next-line no-control-regex
const stripCtl = (s: string): string => s.replace(/[\u0000-\u001f\u007f]/g, ' ')
type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)

const SLOT_ENUMS: Record<string, readonly string[]> = {
  header: ['plain', 'monumental-count', 'sign-band', 'header-plane'],
  shortname: ['pill', 'catalog-number', 'gate-code'],
  grid: ['none', 'faint', 'visible'],
  tags: ['chip', 'colour-strip'],
  icons: ['favicon', 'pictogram'],
  accentRule: ['everywhere', 'active-path-only'],
  detailPlot: ['none', 'pulse'],
}
const LAYOUT_ENUMS: Record<string, readonly string[]> = {
  sidebar: ['left', 'right', 'floating', 'hidden'],
  cardStyle: ['list', 'tile', 'icon', 'preview'],
  density: ['compact', 'comfortable'],
}
const CARD_FIELDS = ['short', 'icon', 'domain', 'type', 'tags', 'desc', 'added', 'updated']
const BG_KINDS = ['none', 'solid', 'gradient', 'image']
const isNum = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max

function tokens(v: unknown, where: string, issues: string[]): Record<string, string> | undefined {
  if (!isObj(v)) { issues.push(`${where}: not a map, dropped`); return undefined }
  const out: Record<string, string> = {}
  for (const [k, val] of Object.entries(v)) {
    const sv = typeof val === 'number' ? String(val) : val
    if (!(TOKEN_KEYS as readonly string[]).includes(k)) issues.push(`${where}.${k}: unknown token, dropped`)
    else if (typeof sv !== 'string' || !isSafeTokenValue(sv)) issues.push(`${where}.${k}: unsafe value, dropped`)
    else out[k] = sv
  }
  return out
}

function slots(v: unknown, issues: string[]): Partial<ThemeSlots> | undefined {
  if (!isObj(v)) { issues.push('slots: not a map, dropped'); return undefined }
  const out: Raw = {}
  for (const [k, val] of Object.entries(v)) {
    if (has(SLOT_ENUMS, k) && SLOT_ENUMS[k].includes(val as string)) out[k] = val
    else if (k === 'gridCell' && isNum(val, 4, 200)) out[k] = val
    else if (k === 'shortPrefix' && typeof val === 'string' && val.length <= 8 && isSafeTokenValue(val)) out[k] = val
    else issues.push(`slots.${k}: invalid, dropped`)
  }
  return out as Partial<ThemeSlots>
}

function layout(v: unknown, issues: string[]): Partial<Layout> | undefined {
  if (!isObj(v)) { issues.push('layout: not a map, dropped'); return undefined }
  const out: Raw = {}
  for (const [k, val] of Object.entries(v)) {
    if (has(LAYOUT_ENUMS, k) && LAYOUT_ENUMS[k].includes(val as string)) out[k] = val
    else if (k === 'columns' && (val === 'auto' || isNum(val, 1, 12))) out[k] = val
    else if (k === 'cardFields' && Array.isArray(val) && val.every((f) => CARD_FIELDS.includes(f as string))) out[k] = val
    else issues.push(`layout.${k}: invalid, dropped`)
  }
  return out as Partial<Layout>
}

function background(v: unknown, issues: string[]): Background | undefined {
  if (!isObj(v) || !BG_KINDS.includes(v.kind as string)) {
    issues.push(isObj(v) && v.kind === 'local' ? 'background: local images are not shareable, dropped' : 'background: invalid, dropped')
    return undefined
  }
  const out: Raw = { kind: v.kind }
  if (v.kind === 'image' && !(typeof v.value === 'string' && /^data:image\/(?!svg)/i.test(v.value.trim()))) {
    issues.push('background: Remote background images are not imported, dropped')
    return undefined
  }
  for (const k of ['value', 'tint']) {
    if (v[k] === undefined) continue
    if (typeof v[k] === 'string' && isSafeTokenValue(v[k])) out[k] = v[k]
    else issues.push(`background.${k}: unsafe value, dropped`)
  }
  for (const [k, max] of [['blur', 100], ['dim', 1]] as const) {
    if (v[k] === undefined) continue
    if (isNum(v[k], 0, max)) out[k] = v[k]
    else issues.push(`background.${k}: invalid, dropped`)
  }
  return out as unknown as Background
}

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
  const issues: string[] = []
  const t = isObj(raw.theme) ? raw.theme : {}
  if (raw.theme !== undefined && !isObj(raw.theme)) issues.push('theme: not a map, ignored')
  const clean = typeof raw.name === 'string' ? stripCtl(raw.name).trim().slice(0, 80) : ''
  const name = clean || 'Imported preset'
  const theme: Raw = {}
  if (typeof t.base === 'string' && has(BUILTINS, t.base)) theme.base = t.base
  else {
    theme.base = DEFAULT_THEME_ID
    issues.push(`base: unknown theme, using ${DEFAULT_THEME_ID}`)
  }
  if (t.mode !== undefined) {
    if (['light', 'dark', 'system'].includes(t.mode as string)) theme.mode = t.mode as Mode
    else issues.push('mode: invalid, dropped')
  }
  for (const k of ['tokens', 'light', 'dark'] as const) if (t[k] !== undefined) theme[k] = tokens(t[k], k, issues)
  if (t.slots !== undefined) theme.slots = slots(t.slots, issues)
  if (t.layout !== undefined) theme.layout = layout(t.layout, issues)
  if (t.background !== undefined) theme.background = background(t.background, issues)
  const hadCss = typeof t.customCss === 'string' && t.customCss.trim() !== ''
  if (hadCss && opts.allowCss) theme.customCss = t.customCss
  for (const k of Object.keys(theme)) if (theme[k] === undefined) delete theme[k]
  for (const k of Object.keys(t)) if (!['base', 'mode', 'tokens', 'light', 'dark', 'slots', 'layout', 'background', 'customCss'].includes(k)) issues.push(`${k}: unknown field, dropped`)
  return { ok: true, preset: { id: newId('preset'), name, theme: theme as unknown as Preset['theme'] }, hadCss, issues }
}
