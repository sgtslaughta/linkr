import type { CSSProperties } from 'react'
import type { Settings } from '../../model/types'
import { hueIndex } from '../../icons/resolve'
import { useSlots } from '../../theme/useTheme'

/** The tag's own colour, else tag-1..4 picked by its top segment (dev/rust and dev/go match). */
export const tagColor = (tag: string, settings: Settings): string =>
  (Object.hasOwn(settings.tags, tag) && settings.tags[tag].color) || `var(--tag-${hueIndex(tag.split('/')[0], 4) + 1})`

export function TagDisplay({ tag, settings }: { tag: string; settings: Settings }) {
  const style = useSlots().tags
  const color = tagColor(tag, settings)
  if (style === 'chip') return <span className="chip" style={{ '--tag': color } as CSSProperties}>{tag}</span>
  return (
    <span className="tag">
      <i className="swatch" style={{ background: color }} aria-hidden />
      {tag}
    </span>
  )
}
