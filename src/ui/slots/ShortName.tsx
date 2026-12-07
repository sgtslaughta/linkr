import type { Link } from '../../model/types'
import type { ThemeSlots } from '../../theme/types'
import { useSlots } from '../../theme/useTheme'

/** catalog-number: prefix+SHORT (SHORT with `prefix` off) · gate-code: SHORT · pill: short as typed · '' without a short. */
export function shortLabel(link: Link, slots: ThemeSlots, prefix = true): string {
  if (!link.short) return ''
  if (slots.shortname === 'pill') return link.short
  const code = link.short.toUpperCase()
  return slots.shortname === 'catalog-number' && prefix ? slots.shortPrefix + code : code
}

/** Every place shows the theme prefix (the catalog number, LR-GH: P2-005); rows, tiles and table cells truncate (the full name is the tooltip). */
export function ShortName({ link, size = 'row' }: { link: Link; size?: 'row' | 'detail' }) {
  const slots = useSlots()
  const row = size === 'row'
  const label = shortLabel(link, slots)
  if (!label) return null
  return <span className={`short short-${slots.shortname} short-${size}`} title={row ? label : undefined}>{label}</span>
}
