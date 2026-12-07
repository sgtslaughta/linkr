import {
  AtSign, BookOpen, GitBranch, Link as LinkMark, MessagesSquare, Music, Newspaper, Play, ShoppingCart, Wrench, type LucideIcon,
} from 'lucide-react'
import { createElement } from 'react'
import type { Link } from '../../model/types'
import { effectiveType } from '../../model/detect'
import { LinkIcon, lucideIcon } from '../../icons/LinkIcon'
import { hostOf } from '../../model/url'
import { useLibrary } from '../../store/library'
import { useIconPx, useSlots } from '../../theme/useTheme'

/** Built-in type pictograms (BUILTIN_TYPES icons); '' is the untyped link. */
export const PICTOGRAMS: Record<string, LucideIcon> = {
  article: Newspaper, video: Play, repo: GitBranch, docs: BookOpen, tool: Wrench,
  forum: MessagesSquare, social: AtSign, shop: ShoppingCart, music: Music, '': LinkMark,
}

/** Pictogram slot: dark square holding the link's resolved icon, the type's white glyph when nothing resolves. Favicon slot: the link's own icon. */
export function LinkGlyph({ link, size: base = 20 }: { link: Link; size?: number }) {
  const size = useIconPx(base) // the Icon size token scales every link icon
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
  const resolves = !!(link.icon?.trim() || hostOf(link.url))
  const typeMark = createElement(Icon, { size: px, strokeWidth: 2, 'aria-hidden': true })
  return (
    <span className="fav picto" data-pictogram={type || 'link'} role="img" aria-label={label} title={label}>
      {/* the link's own icon (chosen, else its site's logo / favicon / letter) wins; the type pictogram is the last fallback */}
      {resolves ? <LinkIcon key={link.id + link.url} link={link} size={px} iconService={settings.iconService} ground="#1a1a1a" /> : typeMark}
    </span>
  )
}
