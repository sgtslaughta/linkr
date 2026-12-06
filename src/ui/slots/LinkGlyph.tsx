import {
  AtSign, BookOpen, GitBranch, Link as LinkMark, MessagesSquare, Music, Newspaper, Play, ShoppingCart, Wrench, type LucideIcon,
} from 'lucide-react'
import { createElement } from 'react'
import type { Link } from '../../model/types'
import { effectiveType } from '../../model/detect'
import { LinkIcon, lucideIcon } from '../../icons/LinkIcon'
import { Glyph } from '../../icons/Glyph'
import { useLibrary } from '../../store/library'
import { useSlots } from '../../theme/useTheme'

/** Built-in type pictograms (BUILTIN_TYPES icons); '' is the untyped link. */
export const PICTOGRAMS: Record<string, LucideIcon> = {
  article: Newspaper, video: Play, repo: GitBranch, docs: BookOpen, tool: Wrench,
  forum: MessagesSquare, social: AtSign, shop: ShoppingCart, music: Music, '': LinkMark,
}

/** Pictogram slot: dark square, white glyph for the link's type. Favicon slot: the link's own icon. */
export function LinkGlyph({ link, size = 20 }: { link: Link; size?: number }) {
  const icons = useSlots().icons
  const settings = useLibrary((s) => s.collection.settings)
  const type = effectiveType(link, settings) ?? ''
  const tip = type ? `Type: ${type}` : undefined
  if (icons !== 'pictogram') {
    return (
      <span className="fav" title={tip}>
        <LinkIcon key={link.id + link.url} link={link} size={size} iconService={settings.iconService} />
      </span>
    )
  }
  const own = settings.types.find((t) => t.id === type)?.icon
  const Icon = (own?.startsWith('lucide:') && lucideIcon(own.slice(7))) || (Object.hasOwn(PICTOGRAMS, type) ? PICTOGRAMS[type] : LinkMark)
  const label = tip ?? 'Link'
  const px = Math.round(size * 0.7)
  // a chosen image url / data: icon is not a Glyph value; draw it, never the pictogram
  const chosenImage = link.icon && /^(https?|data):/i.test(link.icon.trim())
    ? <LinkIcon key={link.id + link.icon} link={link} size={px} iconService={settings.iconService} />
    : undefined
  const typeMark = createElement(Icon, { size: px, strokeWidth: 2, 'aria-hidden': true })
  return (
    <span className="fav picto" data-pictogram={type || 'link'} role="img" aria-label={label} title={label}>
      {/* the link's own icon (picked in the form) wins over its type pictogram */}
      {link.icon ? <Glyph value={link.icon} size={px} strokeWidth={2} fallback={chosenImage ?? typeMark} ground="var(--picto-bg)" /> : typeMark}
    </span>
  )
}
