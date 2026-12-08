import { createElement, forwardRef, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { isGlyphId, normGlyphId } from '../model/glyphId'
import { useResolvedTheme } from '../theme/useTheme'
import type { SetSvg } from './iconify'
import { brandInk } from './ink'
import { lucideIcon } from './LinkIcon'
import { brandBySlug } from './resolve'
import { setIcon, useIconSets, wantSet, withUniqueIds, type SetId } from './sets'

/** ground: a colour, or `var(--name)` read from the drawn element (e.g. the pictogram square's --picto-bg). */
interface Props { value: string; size?: number; strokeWidth?: number; fallback?: ReactNode; ground?: string }

/** A bundled set icon. Its body is sanitised svg from the bundled set (never user text); ids are made unique per copy. */
const SetGlyph = forwardRef<SVGSVGElement, { svg: SetSvg; set: SetId; size: number }>(function SetGlyph({ svg, set, size }, ref) {
  const html = useMemo(() => ({ __html: withUniqueIds(svg, set) }), [svg, set])
  return <svg ref={ref} width={size} height={size} viewBox={svg.viewBox} fill={svg.fill} aria-hidden dangerouslySetInnerHTML={html} />
})

/** The ground colour: the prop, a CSS variable read from the drawn element, or the theme ground. */
function useGround(ref: RefObject<SVGSVGElement | null>, ground: string | undefined, drawn: string): string {
  const theme = useResolvedTheme()
  const name = /^var\((--[\w-]+)\)$/.exec(ground ?? '')?.[1]
  const [css, setCss] = useState('')
  useLayoutEffect(() => {
    if (name && ref.current) setCss(getComputedStyle(ref.current).getPropertyValue(name).trim())
  }, [ref, name, theme.id, theme.mode, drawn])
  return name ? css || theme.tokens.bg : ground ?? theme.tokens.bg
}

/**
 * A chosen icon value: `lucide:<kebab>` and `mono:<slug>` in the text colour, `simple:<slug>` in its brand
 * colour, `logos:`/`fun:` in full colour, or a short emoji. A mark that would vanish on `ground` (default: the
 * theme ground) takes the text colour or its -dark variant. URLs, unknown names, and set icons whose chunk is
 * still loading (or failed) render `fallback`.
 */
export function Glyph({ value, size = 20, strokeWidth = 1.5, fallback = null, ground }: Props) {
  const ver = useIconSets()
  const ref = useRef<SVGSVGElement>(null)
  const color = useGround(ref, ground, `${value}:${ver}`)
  const v = normGlyphId(value.trim())
  const set = /^(logos|fun):/.exec(v)?.[1] as SetId | undefined
  useEffect(() => {
    if (set) wantSet(set)
  }, [set])
  if (set) {
    const svg = isGlyphId(v) ? setIcon(set, v.slice(set.length + 1), color) : undefined
    return svg ? <SetGlyph ref={ref} svg={svg} set={set} size={size} /> : fallback
  }
  if (v.startsWith('lucide:')) {
    const Cmp = lucideIcon(v.slice(7))
    return Cmp ? createElement(Cmp, { size, strokeWidth, 'aria-hidden': true }) : fallback
  }
  const brand = /^(simple|mono):(.+)$/.exec(v)
  if (brand) {
    const b = brandBySlug(brand[2])
    if (!b) return fallback
    const fill = brand[1] === 'mono' ? 'currentColor' : brandInk(b.hex, color)
    return <svg ref={ref} width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d={b.path} fill={fill} /></svg>
  }
  if (!v || /^[a-z][a-z0-9+.-]*:/i.test(v)) return fallback
  return <span className="glyph-text" style={{ fontSize: size * 0.8, lineHeight: 1 }} aria-hidden>{v}</span>
}
