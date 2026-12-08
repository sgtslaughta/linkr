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

/**
 * The shortname as shown: the theme prefix (LR-, P2-005) is decoration in its own span, hidden from assistive tech
 * and left out of a copy (user-select: none, slots.css), so screen readers and copy get the shortname alone.
 */
export function ShortText({ link, slots }: { link: Link; slots: ThemeSlots }) {
  const code = shortLabel(link, slots, false)
  const pfx = shortLabel(link, slots).slice(0, -code.length || undefined)
  return (
    <>
      {pfx && <span className="short-pfx" aria-hidden="true">{pfx}</span>}
      {code}
    </>
  )
}

/** Every place shows the theme prefix (the catalog number, LR-GH: P2-005); rows, tiles and table cells truncate (the shortname is the tooltip). */
export function ShortName({ link, size = 'row' }: { link: Link; size?: 'row' | 'detail' }) {
  const slots = useSlots()
  const row = size === 'row'
  const code = shortLabel(link, slots, false)
  if (!code) return null
  return (
    <span className={`short short-${slots.shortname} short-${size}`} title={row ? code : undefined}>
      <ShortText link={link} slots={slots} />
    </span>
  )
}
