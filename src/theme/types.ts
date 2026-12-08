import type { Tokens } from './tokens'

export type ThemeId = 'catalog-number' | 'index-grid' | 'construction-grid' | 'terminal-yellow'
export type Mode = 'light' | 'dark' | 'system'

export interface ThemeSlots {
  header: 'plain' | 'monumental-count' | 'sign-band' | 'header-plane'
  shortname: 'pill' | 'catalog-number' | 'gate-code'
  shortPrefix: string
  grid: 'none' | 'faint' | 'visible'
  gridCell: number
  tags: 'chip' | 'colour-strip'
  icons: 'favicon' | 'pictogram'
  accentRule: 'everywhere' | 'active-path-only'
  /** The library stats card in the detail pane when no link is selected. */
  detailPlot: 'none' | 'stats'
  /** A texture under the list (main panel only). */
  texture: 'none' | 'topo'
  /** Entry motion of the list title and count, replayed per group (src/ui/slots/TitleMotion.tsx). User presets start at none. */
  titleMotion: 'none' | 'rise' | 'stamp' | 'type' | 'flap'
}

/** What a card can show; density picks a subset (src/ui/views/density.ts), layout.cardFields filters it. */
export const CARD_FIELDS = ['short', 'icon', 'domain', 'type', 'tags', 'desc', 'pinned', 'preview', 'notes', 'added', 'updated'] as const
export type CardField = (typeof CARD_FIELDS)[number]

export interface Layout {
  sidebar: 'left' | 'right' | 'floating' | 'hidden'
  columns: number | 'auto'
  /** A stored legacy 'list' normalizes to 'tile' (normalize.ts): the Cards view always draws cards. */
  cardStyle: 'tile' | 'icon' | 'preview'
  cardFields: CardField[]
  density: 'compact' | 'comfortable' | 'spacious'
}

export interface Background {
  kind: 'none' | 'solid' | 'gradient' | 'image' | 'local'
  value?: string
  blur?: number
  dim?: number
  tint?: string
}

export interface ThemeSettings {
  base?: string
  mode?: Mode
  tokens?: Partial<Tokens>
  light?: Partial<Tokens>
  dark?: Partial<Tokens>
  slots?: Partial<ThemeSlots>
  layout?: Partial<Layout>
  background?: Background
  customCss?: string
  presets?: Preset[]
}

export interface Preset {
  id: string
  name: string
  theme: Omit<ThemeSettings, 'presets'> & { base: ThemeId }
}

export interface ThemeDef {
  id: ThemeId
  name: string
  native: 'light' | 'dark'
  slots: ThemeSlots
  layout: Layout
  light: Tokens
  dark: Tokens
}

export interface ResolvedTheme {
  id: ThemeId
  mode: 'light' | 'dark'
  slots: ThemeSlots
  layout: Layout
  tokens: Tokens
  background: Background
  customCss: string
  issues: string[]
}
