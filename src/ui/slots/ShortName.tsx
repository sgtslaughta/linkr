import type { Link } from '../../model/types'
import type { ThemeSlots } from '../../theme/types'
import { useSlots } from '../../theme/useTheme'

/** catalog-number: prefix+SHORT · gate-code: SHORT · pill: short as typed · '' without a short. */
export function shortLabel(link: Link, slots: ThemeSlots): string {
  if (!link.short) return ''
  if (slots.shortname === 'pill') return link.short
  const code = link.short.toUpperCase()
  return slots.shortname === 'catalog-number' ? slots.shortPrefix + code : code
}

export function ShortName({ link, size = 'row' }: { link: Link; size?: 'row' | 'detail' }) {
  const slots = useSlots()
  const label = shortLabel(link, slots)
  if (!label) return null
  return <span className={`short short-${slots.shortname} short-${size}`}>{label}</span>
}
