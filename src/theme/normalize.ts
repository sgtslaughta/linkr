import { DATA_IMAGE } from '../model/iconUrl'
import { isSafeImageUrl } from './background'
import { BUILTINS, DEFAULT_THEME_ID } from './builtins'
import { TOKEN_KEYS, isSafeTokenValue } from './tokens'
import { CARD_FIELDS, type Background, type Layout, type Preset, type ThemeSettings, type ThemeSlots } from './types'

type Raw = Record<string, unknown>
const has = (o: object, k: string): boolean => Object.hasOwn(o, k)
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
// eslint-disable-next-line no-control-regex
export const stripCtl = (s: string): string => s.replace(/[\u0000-\u001f\u007f]/g, ' ')
const show = (v: unknown): string => stripCtl(String(typeof v === 'object' ? JSON.stringify(v) : v)).slice(0, 40)

const SLOT_ENUMS: Record<string, readonly string[]> = {
  header: ['plain', 'monumental-count', 'sign-band', 'header-plane'],
  shortname: ['pill', 'catalog-number', 'gate-code'],
  grid: ['none', 'faint', 'visible'],
  tags: ['chip', 'colour-strip'],
  icons: ['favicon', 'pictogram'],
  accentRule: ['everywhere', 'active-path-only'],
  detailPlot: ['none', 'stats'],
  texture: ['none', 'topo'],
  titleMotion: ['none', 'rise', 'stamp', 'type', 'flap'],
}
const LAYOUT_ENUMS: Record<string, readonly string[]> = {
  sidebar: ['left', 'right', 'floating', 'hidden'],
  cardStyle: ['tile', 'icon', 'preview'],
  density: ['compact', 'comfortable', 'spacious'],
}
const MODES = ['light', 'dark', 'system']
const FIELDS = ['base', 'mode', 'tokens', 'light', 'dark', 'slots', 'layout', 'background', 'customCss', 'presets']
/** Background image data URIs above this are dropped (the file syncs everywhere). */
export const MAX_DATA_IMAGE = 2 * 1024 * 1024
const WEIGHT = /^[4-7]00$/
const NOT_MAP = (where: string) => `${where}: not a map, dropped`

function tokens(v: unknown, where: string, issues: string[]): Record<string, string> | undefined {
  if (!isObj(v)) { issues.push(NOT_MAP(where)); return undefined }
  const out: Record<string, string> = {}
  for (const [k, val] of Object.entries(v)) {
    const sv = typeof val === 'number' ? String(val) : val
    if (!(TOKEN_KEYS as readonly string[]).includes(k)) issues.push(`Unknown token "${show(k)}" in ${where}`)
    else if (typeof sv !== 'string' || !isSafeTokenValue(sv) || (k === 'weight' && !WEIGHT.test(sv))) issues.push(`Unsafe value for ${k}`)
    else out[k] = sv
  }
  return out
}

function enums(v: unknown, where: string, table: Record<string, readonly string[]>, extra: (k: string, val: unknown) => boolean, issues: string[]): Raw | undefined {
  if (!isObj(v)) { issues.push(NOT_MAP(where)); return undefined }
  const out: Raw = {}
  for (const [k, val] of Object.entries(v)) {
    if ((has(table, k) && table[k].includes(val as string)) || extra(k, val)) out[k] = val
    else if (has(table, k)) issues.push(`Unknown value "${show(val)}" for ${where}.${k}`)
    else issues.push(`Unknown setting "${show(k)}" in ${where}, dropped`)
  }
  return out
}

const slotExtra = (k: string, val: unknown) =>
  (k === 'gridCell' && isNum(val, 4, 200)) || (k === 'shortPrefix' && typeof val === 'string' && val.length <= 8 && isSafeTokenValue(val))
const layoutExtra = (k: string, val: unknown) =>
  (k === 'columns' && (val === 'auto' || isNum(val, 1, 12))) ||
  (k === 'cardFields' && Array.isArray(val) && val.every((f) => (CARD_FIELDS as readonly string[]).includes(f as string)))

function background(v: unknown, imported: boolean, library: boolean, issues: string[]): Background | undefined {
  const kinds = imported ? ['none', 'solid', 'gradient', 'image'] : ['none', 'solid', 'gradient', 'image', 'local']
  if (!isObj(v) || !kinds.includes(v.kind as string)) {
    issues.push(isObj(v) && v.kind === 'local' ? 'background: local images are not shareable, dropped' : 'background: invalid, dropped')
    return undefined
  }
  const out: Raw = { kind: v.kind }
  // Older data: kept (the device holding the image still shows it); new writes never put it here.
  if (library && v.kind === 'local') issues.push('background: a device-only image is saved in the library; other devices show none')
  // Images: never SVG (script surface). Shared presets only as inline raster data (no remote fetches /
  // tracking); the user's own settings may also name an http(s) image (isSafeImageUrl: no url breakouts).
  if (v.kind === 'image' && typeof v.value === 'string' && v.value.length > MAX_DATA_IMAGE) {
    issues.push('background: image is over 2 MB, dropped')
    return undefined
  }
  if (v.kind === 'image' && !(typeof v.value === 'string' && (imported ? DATA_IMAGE.test(v.value) : isSafeImageUrl(v.value)))) {
    issues.push(imported ? 'background: Remote background images are not imported, dropped' : 'background: unsafe image URL, dropped')
    return undefined
  }
  for (const k of ['value', 'tint']) {
    if (v[k] === undefined) continue
    // data: URIs are long and contain ';': DATA_IMAGE above already pins them to base64.
    const ok = typeof v[k] === 'string' && (k === 'value' && v.kind === 'image' ? true : isSafeTokenValue(v[k]))
    if (ok) out[k] = v[k]
    else issues.push(`Unsafe value for background.${k}`)
  }
  for (const [k, max] of [['blur', 100], ['dim', 1]] as const) {
    if (v[k] === undefined) continue
    if (isNum(v[k], 0, max)) out[k] = v[k]
    else issues.push(`background.${k}: invalid, dropped`)
  }
  return out as unknown as Background
}

/** presetIds === null: a preset's own theme (base must be a built-in, no nested presets). */
function norm(raw: Raw, imported: boolean, presetIds: string[] | null, issues: string[], library = false): ThemeSettings {
  const theme: Raw = {}
  const b = raw.base
  if (b !== undefined) {
    if (typeof b === 'string' && (has(BUILTINS, b) || presetIds?.includes(b))) theme.base = b
    else issues.push(`Unknown theme "${show(b)}", using ${BUILTINS[DEFAULT_THEME_ID].name}`)
  }
  if (presetIds === null && theme.base === undefined) theme.base = DEFAULT_THEME_ID
  if (raw.mode !== undefined) {
    if (MODES.includes(raw.mode as string)) theme.mode = raw.mode
    else issues.push(`Unknown value "${show(raw.mode)}" for mode`)
  }
  for (const k of ['tokens', 'light', 'dark'] as const) if (raw[k] !== undefined) theme[k] = tokens(raw[k], k, issues)
  // Legacy: the 'pulse' plot became the library stats card.
  const slots = isObj(raw.slots) && raw.slots.detailPlot === 'pulse' ? { ...raw.slots, detailPlot: 'stats' } : raw.slots
  if (slots !== undefined) theme.slots = enums(slots, 'slots', SLOT_ENUMS, slotExtra, issues) as Partial<ThemeSlots>
  // Legacy: cardStyle 'list' (rows in the Cards view) became cards; the Table view has the rows.
  const layout = isObj(raw.layout) && raw.layout.cardStyle === 'list' ? { ...raw.layout, cardStyle: 'tile' } : raw.layout
  if (layout !== undefined) theme.layout = enums(layout, 'layout', LAYOUT_ENUMS, layoutExtra, issues) as Partial<Layout>
  if (raw.background !== undefined) theme.background = background(raw.background, imported, library, issues)
  if (raw.customCss !== undefined) {
    if (typeof raw.customCss === 'string') theme.customCss = raw.customCss
    else issues.push('customCss: not text, dropped')
  }
  if (presetIds !== null && raw.presets !== undefined) theme.presets = presets(raw.presets, imported, issues)
  for (const k of Object.keys(theme)) if (theme[k] === undefined) delete theme[k]
  const allowed = presetIds === null ? FIELDS.slice(0, -1) : FIELDS
  for (const k of Object.keys(raw)) if (!allowed.includes(k)) issues.push(`${show(k)}: unknown field, dropped`)
  return theme as ThemeSettings
}

function presets(v: unknown, imported: boolean, issues: string[]): Preset[] | undefined {
  if (!Array.isArray(v)) { issues.push('presets: not a list, dropped'); return undefined }
  const out: Preset[] = []
  for (const p of v) {
    if (!isObj(p) || typeof p.id !== 'string' || !isObj(p.theme) || out.some((o) => o.id === p.id)) {
      issues.push('presets: invalid entry, dropped')
      continue
    }
    const name = typeof p.name === 'string' ? stripCtl(p.name).trim().slice(0, 80) : ''
    out.push({ id: p.id, name: name || 'Preset', theme: norm(p.theme, imported, null, issues) as Preset['theme'] })
  }
  return out
}

/**
 * Untrusted theme settings -> a clean copy plus human-readable issues. Never throws.
 * `imported`: shared input (preset files) — no device-bound local backgrounds.
 * `library`: the synced settings — a local background there is reported (it only exists on one device).
 */
export function normalizeThemeSettings(raw: unknown, opts: { imported?: boolean; preset?: boolean; library?: boolean } = {}): { theme: ThemeSettings; issues: string[] } {
  const issues: string[] = []
  if (!isObj(raw)) {
    if (raw !== undefined && raw !== null) issues.push('theme: not a map, ignored')
    return { theme: opts.preset ? { base: DEFAULT_THEME_ID } : {}, issues }
  }
  const ids = Array.isArray(raw.presets) ? raw.presets.flatMap((p) => (isObj(p) && typeof p.id === 'string' ? [p.id] : [])) : []
  return { theme: norm(raw, !!opts.imported, opts.preset ? null : ids, issues, !!opts.library), issues }
}
