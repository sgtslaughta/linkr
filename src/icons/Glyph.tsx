import { createElement, useEffect, useMemo, type ReactNode } from 'react'
import { isGlyphId } from '../model/glyphId'
import { useResolvedTheme } from '../theme/useTheme'
import type { SetSvg } from './iconify'
import { brandInk } from './ink'
import { lucideIcon } from './LinkIcon'
import { brandBySlug } from './resolve'
import { loadSet, setIcon, useIconSets, withUniqueIds, type SetId } from './sets'

interface Props { value: string; size?: number; strokeWidth?: number; fallback?: ReactNode; ground?: string }

/** A bundled set icon. Its body is sanitised svg from the bundled set (never user text); ids are made unique per copy. */
function SetGlyph({ svg, set, size }: { svg: SetSvg; set: SetId; size: number }) {
  const html = useMemo(() => ({ __html: withUniqueIds(svg, set) }), [svg, set])
  return <svg width={size} height={size} viewBox={svg.viewBox} fill={svg.fill} aria-hidden dangerouslySetInnerHTML={html} />
}

/**
 * A chosen icon value: `lucide:<kebab>` and `mono:<slug>` in the text colour, `simple:<slug>` in its brand
 * colour, `logos:`/`fun:` in full colour, or a short emoji. A mark that would vanish on `ground` (default: the
 * theme ground) takes the text colour or its -dark variant. URLs and unknown names render `fallback`.
 */
export function Glyph({ value, size = 20, strokeWidth = 1.5, fallback = null, ground }: Props) {
  useIconSets()
  const bg = useResolvedTheme().tokens.bg
  const v = value.trim()
  const set = /^(logos|fun):/.exec(v)?.[1] as SetId | undefined
  useEffect(() => void (set && loadSet(set)), [set])
  if (set) {
    const svg = isGlyphId(v) ? setIcon(set, v.slice(set.length + 1), ground ?? bg) : undefined
    return svg ? <SetGlyph svg={svg} set={set} size={size} /> : fallback
  }
  if (v.startsWith('lucide:')) {
    const Cmp = lucideIcon(v.slice(7))
    return Cmp ? createElement(Cmp, { size, strokeWidth, 'aria-hidden': true }) : fallback
  }
  const brand = /^(simple|mono):(.+)$/.exec(v)
  if (brand) {
    const b = brandBySlug(brand[2])
    if (!b) return fallback
    const fill = brand[1] === 'mono' ? 'currentColor' : brandInk(b.hex, ground ?? bg)
    return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d={b.path} fill={fill} /></svg>
  }
  if (!v || /^[a-z][a-z0-9+.-]*:/i.test(v)) return fallback
  return <span className="glyph-text" style={{ fontSize: size * 0.8, lineHeight: 1 }} aria-hidden>{v}</span>
}
