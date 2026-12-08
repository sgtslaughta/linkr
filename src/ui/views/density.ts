import type { CardField, Layout } from '../../theme/types'

export type Density = Layout['density']

/** The three levels, tightest first, with their names (the top-bar control and the theme panel). */
export const DENSITIES: [Density, string][] = [['compact', 'Compact'], ['comfortable', 'Comfortable'], ['spacious', 'Spacious']]

/** Table row height per density: TableView windows on it and writes it to the table as --dt-h. */
export const TABLE_ROW_H: Record<Density, number> = { compact: 28, comfortable: 32, spacious: 44 }

/**
 * The table row TableView windows on: the density's height moved by the Row height difference (`delta`), never
 * shorter than what a row holds. A cell grows past its height to fit its content, and the windowing math must
 * match the rows drawn: the icon box (Icon size × 1.125, table.css) or the 24px launch button, the spacious
 * description line (16px) and the row's bottom line (Border width).
 */
export function tableRowH(density: Density, delta: number, iconSize: number, borderW: number): number {
  const content = Math.max(24, Math.ceil(iconSize * 1.125)) + (density === 'spacious' ? 16 : 0) + Math.ceil(borderW)
  return Math.max((TABLE_ROW_H[density] ?? TABLE_ROW_H.comfortable) + delta, content)
}

/** What a card shows at each density; the theme's cardFields then filter it (the title always shows). */
export const DENSITY_FIELDS: Record<Density, CardField[]> = {
  compact: ['icon', 'domain', 'tags', 'preview'],
  comfortable: ['icon', 'domain', 'tags', 'short', 'type', 'desc', 'pinned', 'preview'],
  spacious: ['icon', 'domain', 'tags', 'short', 'type', 'desc', 'pinned', 'preview', 'notes', 'added', 'updated'],
}
