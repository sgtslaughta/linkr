import type { Collection, Group, Id } from '../model/types'
import { checkBackground } from './background'
import { contrast, isOpaqueColor, mixOver } from './contrast'
import { normalizeThemeSettings, stripCtl } from './normalize'
import { isSafeTokenValue } from './tokens'
import type { Background, Layout, ResolvedTheme } from './types'

/** A group's appearance override, stored at group.theme (YAML `theme:`), synced with the library. */
export interface GroupThemeOverride {
  background?: Background
  accent?: string
  layout?: Partial<Layout>
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Untrusted group.theme -> a clean override plus issues. Never throws. Same rules as the library's theme
 * settings, but no device-only (local) backgrounds; the accent must be an opaque hex/rgb() colour
 * (its contrast has to be computable) and a safe token value.
 */
export function normalizeGroupTheme(raw: unknown): { theme: GroupThemeOverride; issues: string[] } {
  const issues: string[] = []
  if (!isObj(raw)) {
    if (raw !== undefined && raw !== null) issues.push('group theme: not a map, ignored')
    return { theme: {}, issues }
  }
  const out: GroupThemeOverride = {}
  if (raw.accent !== undefined) {
    const a = raw.accent
    if (typeof a === 'string' && isSafeTokenValue(a) && isOpaqueColor(a) && (globalThis.CSS?.supports?.('color', a) ?? true)) out.accent = a
    else issues.push('accent: use a hex or rgb() colour, dropped')
  }
  // Like the library's own theme background (http(s) images pass isSafeImageUrl), except device-only images.
  const local = isObj(raw.background) && raw.background.kind === 'local'
  if (local) issues.push('background: device-only images are not used in a group, dropped')
  const n = normalizeThemeSettings({ background: local ? undefined : raw.background, layout: raw.layout })
  issues.push(...n.issues)
  if (n.theme.background) {
    const bg = checkBackground(n.theme.background)
    if (bg.issue) issues.push(bg.issue)
    else out.background = bg.bg
  }
  if (n.theme.layout && Object.keys(n.theme.layout).length) out.layout = n.theme.layout
  for (const k of Object.keys(raw)) if (!['accent', 'background', 'layout'].includes(k)) issues.push(`${stripCtl(k).slice(0, 40)}: unknown field, dropped`)
  return { theme: out, issues }
}

/** Root-to-group path, or null when the id is not in the tree. */
export function pathTo(groups: Group[], id: Id): Group[] | null {
  for (const g of groups) {
    if (g.id === id) return [g]
    const sub = pathTo(g.groups, id)
    if (sub) return [g, ...sub]
  }
  return null
}

/**
 * The override in effect for a group: nearest ancestor wins per key; layout fields merge.
 * `preview` (a group form's unsaved appearance, theme/groupPreview.ts) stands in for that group's own theme.
 */
export function groupOverride(c: Collection, groupId: Id | null, preview?: { groupId: Id | null; theme?: unknown }): GroupThemeOverride {
  const out: GroupThemeOverride = {}
  for (const g of (groupId && pathTo(c.groups, groupId)) || []) {
    const { theme } = normalizeGroupTheme(preview?.groupId === g.id ? preview.theme : g.theme)
    if (theme.accent) out.accent = theme.accent
    if (theme.background) out.background = theme.background
    if (theme.layout) out.layout = { ...out.layout, ...theme.layout }
  }
  return out
}

/** Text for an accent ground: `current` if it reaches 4.5:1, else the better of fg/bg, else of black/white. */
function textOn(accent: string, current: string, t: ResolvedTheme): string | undefined {
  if (contrast(current, accent) >= 4.5) return undefined
  const best = (cs: string[]) => cs.reduce((a, b) => (contrast(b, accent) > contrast(a, accent) ? b : a))
  const pick = best([t.tokens.fg, t.tokens.bg])
  return contrast(pick, accent) >= 4.5 ? pick : best(['#000000', '#FFFFFF'])
}

/**
 * The accent drawn on `ground`, reaching `min`: undefined if the accent already does, else the accent mixed
 * toward `toward` in 10% steps, else the better of black/white.
 */
function readable(accent: string, ground: string, toward: string, min: number): string | undefined {
  if (contrast(accent, ground) >= min) return undefined
  for (let i = 1; i <= 10; i++) {
    const c = mixOver(toward, accent, i / 10)
    if (c && contrast(c, ground) >= min) return c
  }
  return contrast('#000000', ground) > contrast('#FFFFFF', ground) ? '#000000' : '#FFFFFF'
}

/**
 * Custom properties for `.shell`: --accent (+ --sel where the theme paints selection in its accent), and only
 * where the group accent fails: --on-accent / --on-sel (4.5:1 on it), --accent-text (4.5:1 on --bg),
 * --accent-ring (3:1 on --bg: marks, boundaries) and --accent-nav (3:1 on --nav: Terminal Yellow's ring).
 */
export function groupVars(o: GroupThemeOverride, theme: ResolvedTheme): Record<string, string> {
  const a = o.accent
  if (!a) return {}
  const t = theme.tokens
  const vars: Record<string, string> = { '--accent': a }
  const onAccent = textOn(a, t.onAccent, theme)
  if (onAccent) vars['--on-accent'] = onAccent
  if (t.sel.trim().toLowerCase() === t.accent.trim().toLowerCase()) {
    vars['--sel'] = a
    const onSel = textOn(a, t.onSel, theme)
    if (onSel) vars['--on-sel'] = onSel
  }
  const extra = {
    '--accent-text': readable(a, t.bg, t.fg, 4.5),
    '--accent-ring': readable(a, t.bg, t.fg, 3),
    '--accent-nav': readable(a, t.nav, t.onNav, 3),
  }
  for (const [k, v] of Object.entries(extra)) if (v) vars[k] = v
  return vars
}
