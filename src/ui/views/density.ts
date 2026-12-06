import type { CardField, Layout } from '../../theme/types'

export type Density = Layout['density']

/** What a card shows at each density; the theme's cardFields then filter it (the title always shows). */
export const DENSITY_FIELDS: Record<Density, CardField[]> = {
  compact: ['icon', 'domain', 'tags'],
  comfortable: ['icon', 'domain', 'tags', 'short', 'type', 'desc', 'pinned'],
}
