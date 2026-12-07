import { BG_VARS } from './background'
import { BUILTINS } from './builtins'
import { TOKEN_KEYS, isSafeTokenValue, tokenVar } from './tokens'
import type { ResolvedTheme } from './types'

const ATTR_VALUE = /^[a-z0-9-]{1,40}$/
/** Token vars, plus the background vars BackgroundLayer owns. */
const TOKEN_VARS = new Set<string>([...TOKEN_KEYS.map(tokenVar), ...BG_VARS, '--row-d', '--border-d', '--mono-code', '--card-span'])

const pxOf = (v: string) => (/^-?\d+(\.\d+)?px$/.test(v.trim()) ? Number.parseFloat(v) : Number.NaN)
/** A px token minus the theme's own (px); 0 when either isn't px. */
function delta(t: ResolvedTheme, k: 'rowH' | 'borderW'): number {
  const d = pxOf(t.tokens[k]) - pxOf(BUILTINS[t.id]?.[t.mode][k] ?? '')
  return Number.isFinite(d) ? d : 0
}
/** Row height minus the theme's own (px). Views add it to their row heights (--row-d), so the default changes nothing. */
export const rowDelta = (t: ResolvedTheme): number => delta(t, 'rowH')

/** Card width (px) per grid-theme card span 1–3: the Card width control writes these in Index Grid and Construction Grid. */
export const SPAN_PX = [168, 244, 320] as const
/** Grid tracks a card spans in grid themes (1–3): the nearest of SPAN_PX to the Card width token. */
export function cardSpan(cardW: string): number {
  const w = pxOf(cardW)
  if (!Number.isFinite(w)) return 1
  return SPAN_PX.reduce((best, px, i) => (Math.abs(px - w) < Math.abs(SPAN_PX[best - 1] - w) ? i + 1 : best), 1)
}

/** ':root{--bg:#000000;…}', one declaration per token. Only safe values (normalize already enforced it). */
export function themeCss(t: ResolvedTheme): string {
  return `:root{${TOKEN_KEYS.filter((k) => isSafeTokenValue(t.tokens[k])).map((k) => `${tokenVar(k)}:${t.tokens[k]}`).join(';')}}`
}

/** data-* attributes (camelCase dataset keys) written on <html>. */
function attrsOf(t: ResolvedTheme): Record<string, string> {
  const { slots: s, layout: l } = t
  return {
    theme: t.id, mode: t.mode, header: s.header, shortname: s.shortname, grid: s.grid, tags: s.tags, icons: s.icons,
    accentRule: s.accentRule, texture: s.texture, titleMotion: s.titleMotion, sidebar: l.sidebar, cardStyle: l.cardStyle, density: l.density,
  }
}

/**
 * Tokens go on <html> through CSSOM setProperty (allowed under a strict style-src CSP, unlike an injected
 * <style>), so dialogs in the top layer inherit them too.
 */
function setVars(root: HTMLElement, t: ResolvedTheme) {
  // Only token (and background) vars live inline on <html>: drop any other custom property (stale or injected).
  for (const name of [...root.style]) if (name.startsWith('--') && !TOKEN_VARS.has(name)) root.style.removeProperty(name)
  for (const k of TOKEN_KEYS) {
    const v = t.tokens[k]
    if (isSafeTokenValue(v)) root.style.setProperty(tokenVar(k), v)
    else root.style.removeProperty(tokenVar(k))
  }
  root.style.setProperty('--row-d', `${rowDelta(t)}px`)
  root.style.setProperty('--card-span', String(cardSpan(t.tokens.cardW))) // grid themes: tiles.css spans this many tracks
  // Border width minus the theme's own: for lines that are not 1× the border (the Columns 2px rule)
  root.style.setProperty('--border-d', `${delta(t, 'borderW')}px`)
  // a mono font that is not the theme's own: themes that swap code to JetBrains Mono use it instead (CG, TY)
  const mono = t.tokens.mono
  if (mono !== BUILTINS[t.id]?.[t.mode].mono && isSafeTokenValue(mono)) root.style.setProperty('--mono-code', mono)
  else root.style.removeProperty('--mono-code')
}

export function applyTheme(t: ResolvedTheme, doc: Document = document): void {
  const root = doc.documentElement
  setVars(root, t)
  for (const [k, v] of Object.entries(attrsOf(t))) if (ATTR_VALUE.test(v)) root.dataset[k] = v
  root.style.colorScheme = t.mode
  let meta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) {
    meta = doc.createElement('meta')
    meta.name = 'theme-color'
    doc.head.append(meta)
  }
  meta.content = t.tokens.bg
}
