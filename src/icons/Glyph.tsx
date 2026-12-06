import { createElement, type ReactNode } from 'react'
import { lucideIcon } from './LinkIcon'
import { brandBySlug } from './resolve'

interface Props { value: string; size?: number; strokeWidth?: number; fallback?: ReactNode }

/**
 * A chosen icon value drawn in the text colour: `lucide:<kebab>`, `simple:<slug>` (brand hexes can
 * vanish on the ground) or a short emoji. URLs and unknown names render `fallback`.
 */
export function Glyph({ value, size = 20, strokeWidth = 1.5, fallback = null }: Props) {
  const v = value.trim()
  if (v.startsWith('lucide:')) {
    const Cmp = lucideIcon(v.slice(7))
    return Cmp ? createElement(Cmp, { size, strokeWidth, 'aria-hidden': true }) : fallback
  }
  if (v.startsWith('simple:')) {
    const b = brandBySlug(v.slice(7))
    return b ? <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d={b.path} fill="currentColor" /></svg> : fallback
  }
  if (!v || /^[a-z][a-z0-9+.-]*:/i.test(v)) return fallback
  return <span className="glyph-text" style={{ fontSize: size * 0.8, lineHeight: 1 }} aria-hidden>{v}</span>
}
