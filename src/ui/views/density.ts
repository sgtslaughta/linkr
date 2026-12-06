import type { CardField, Layout } from '../../theme/types'

export type Density = Layout['density']

/** The three levels, tightest first, with their names (the top-bar control and the theme panel). */
export const DENSITIES: [Density, string][] = [['compact', 'Compact'], ['comfortable', 'Comfortable'], ['spacious', 'Spacious']]

/** Table row height per density: TableView windows on it and writes it to the table as --dt-h. */
export const TABLE_ROW_H: Record<Density, number> = { compact: 28, comfortable: 32, spacious: 44 }

/** What a card shows at each density; the theme's cardFields then filter it (the title always shows). */
export const DENSITY_FIELDS: Record<Density, CardField[]> = {
  compact: ['icon', 'domain', 'tags'],
  comfortable: ['icon', 'domain', 'tags', 'short', 'type', 'desc', 'pinned'],
  spacious: ['icon', 'domain', 'tags', 'short', 'type', 'desc', 'pinned', 'preview', 'notes', 'added', 'updated'],
}
