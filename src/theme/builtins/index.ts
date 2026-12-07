import { CARD_FIELDS, type Layout, type ThemeDef, type ThemeId, type ThemeSlots } from '../types'
import type { Tokens } from '../tokens'
import { catalogNumber } from './catalog-number'
import { constructionGrid } from './construction-grid'
import { indexGrid } from './index-grid'
import { terminalYellow } from './terminal-yellow'

/** Per-theme source: only the values that differ from `shared`/derived defaults. */
export interface ThemeSource {
  id: ThemeId
  name: string
  native: 'light' | 'dark'
  slots: ThemeSlots
  common: Partial<Tokens>
  light: Partial<Tokens>
  dark: Partial<Tokens>
}

export const DEFAULT_THEME_ID: ThemeId = 'catalog-number'

const shared: Partial<Tokens> = {
  tag1: '#E4002B', tag2: '#00A3E0', tag3: '#FFC72C', tag4: '#00B140',
  ok: '#00B140', fontSize: '13px', tracking: '0', weight: '500', space: '8px',
  iconSize: '16px', cardW: '168px', borderW: '1px', shadow: 'none', surfaceAlpha: '1', surfaceBlur: '0px',
}

/** Every built-in theme shows cards with every field; density decides how much of it fits (DENSITY_FIELDS). */
const layout = (): Layout => ({
  sidebar: 'left', columns: 'auto', cardStyle: 'tile', cardFields: [...CARD_FIELDS], density: 'comfortable',
})

function alpha(hex: string, a: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `rgba(${r},${g},${b},${a})`
}

function build(s: ThemeSource, mode: 'light' | 'dark'): Tokens {
  const dark = mode === 'dark'
  const t: Partial<Tokens> & Pick<Tokens, 'fg' | 'bg' | 'line' | 'bad'> = {
    ...shared,
    bad: dark ? '#E4002B' : '#C8001F',
    warn: dark ? '#FFC72C' : '#8A5A00', // yellow is under 1.6:1 on light grounds (status glyphs, warn rules)
    ...s.common,
    ...s[mode],
  } as Tokens
  return {
    line2: alpha(t.fg, 0.14),
    hover: alpha(t.fg, dark ? 0.07 : 0.05), // the non-primary hover tint (T1): visible on a bordered button, below --sel
    chip: alpha(t.fg, dark ? 0.14 : 0.08),
    marker: t.bad,
    nav: t.bg,
    onNav: t.fg,
    gridLine: t.line,
    ...t,
  } as Tokens // safe: shared + every theme's light/dark maps together cover all TOKEN_KEYS (asserted in builtins.test.ts)
}

const def = (s: ThemeSource): ThemeDef => ({
  id: s.id, name: s.name, native: s.native, slots: s.slots, layout: layout(),
  light: build(s, 'light'), dark: build(s, 'dark'),
})

export const BUILTINS: Record<ThemeId, ThemeDef> = {
  'catalog-number': def(catalogNumber),
  'index-grid': def(indexGrid),
  'construction-grid': def(constructionGrid),
  'terminal-yellow': def(terminalYellow),
}
