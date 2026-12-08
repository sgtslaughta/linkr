import type { IconifyJSON } from '@iconify/types'
import { getIconData, iconToSVG, replaceIDs } from '@iconify/utils'

/** Lazy helper for the bundled iconify sets (its own chunk, loaded with the first set). */

/** An icon ready to draw: viewBox, sanitised inner SVG markup and the solid colours it paints. */
export interface SetSvg { viewBox: string; body: string; colors: string[]; ids: boolean; fill?: string }

const SVG_NS = 'http://www.w3.org/2000/svg'
/** The svg drawing family; anything else (script, style, foreignObject, image, a…) is dropped with its subtree. */
const ELEMENTS = new Set([
  'g', 'defs', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'use', 'symbol',
  'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'pattern', 'filter',
  'feGaussianBlur', 'feColorMatrix', 'feComposite', 'feFlood', 'feBlend', 'feOffset', 'feMerge', 'feMergeNode', 'feMorphology',
])
const ATTRS = new Set([
  'id', 'd', 'points', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'fx', 'fy', 'width', 'height',
  'transform', 'opacity', 'fill', 'fill-opacity', 'fill-rule', 'clip-rule', 'clip-path', 'mask', 'filter',
  'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray',
  'offset', 'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform', 'spreadMethod', 'href', 'xlink:href',
  'maskUnits', 'maskContentUnits', 'mask-type', 'clipPathUnits', 'patternUnits', 'patternTransform', 'viewBox',
  'filterUnits', 'primitiveUnits', 'color-interpolation-filters', 'in', 'in2', 'result', 'stdDeviation', 'values',
  'type', 'mode', 'operator', 'radius', 'dx', 'dy', 'flood-color', 'flood-opacity', 'k1', 'k2', 'k3', 'k4',
])
/** Attribute values may only point inside the icon (url(#id), #id), never at a resource. */
const OUTSIDE = /url\((?!#)|javascript:|data:|\/\//i

function clean(el: Element): void {
  for (const child of [...el.children]) {
    if (!ELEMENTS.has(child.localName) || child.namespaceURI !== SVG_NS) child.remove()
    else clean(child)
  }
  // style="mask-type:alpha" becomes the same presentation attribute (no inline style in the page)
  const style = el.getAttribute('style')
  if (style) for (const d of style.split(';')) {
    const [k, v] = d.split(':').map((s) => s.trim())
    if (k && v && ATTRS.has(k) && !el.hasAttribute(k)) el.setAttribute(k, v)
  }
  for (const a of [...el.attributes]) {
    const v = a.value
    const ok = ATTRS.has(a.name) && !OUTSIDE.test(v) && (!/href$/.test(a.name) || v.startsWith('#'))
    if (!ok) el.removeAttributeNode(a)
  }
}

/** Keep only svg drawing elements and attributes; returns the inner markup. */
export function sanitizeSvgBody(body: string): string {
  const doc = new DOMParser().parseFromString(`<svg xmlns="${SVG_NS}" xmlns:xlink="http://www.w3.org/1999/xlink">${body}</svg>`, 'image/svg+xml')
  const root = doc.documentElement
  if (root.localName !== 'svg' || doc.getElementsByTagName('parsererror').length) return ''
  clean(root)
  const out = new XMLSerializer().serializeToString(root)
  return out.slice(out.indexOf('>') + 1, out.lastIndexOf('</svg>'))
}

/** The solid colours an icon paints (fill, stroke, stop-color), lower case. */
export const colorsOf = (body: string): string[] =>
  [...new Set([...body.matchAll(/(?:fill|stroke|stop-color)="(#[0-9a-f]{3,6}|[a-z]+)"/gi)].map((m) => m[1].toLowerCase()))]
    .filter((c) => c !== 'none' && c !== 'currentcolor')

/** One icon (aliases resolved) as a sanitised svg, or undefined when the set has no such name. */
export function renderIcon(data: IconifyJSON, name: string): SetSvg | undefined {
  const icon = getIconData(data, name)
  if (!icon) return
  const svg = iconToSVG(icon)
  const body = sanitizeSvgBody(svg.body)
  // a shape with no fill paints the default black
  const bare = /<(path|rect|circle|ellipse|polygon)\b(?![^>]*\bfill=)/.test(body) && !/<g\b[^>]*\bfill=/.test(body)
  const colors = colorsOf(body)
  return { viewBox: svg.attributes.viewBox, body, colors: bare ? [...colors, '#000000'] : colors, ids: / id="/.test(body) }
}

/** Every icon and alias name in a set. */
export const namesOf = (data: IconifyJSON): string[] => [...Object.keys(data.icons), ...Object.keys(data.aliases ?? {})].sort()

/** Fresh ids per drawn copy, so two copies of a gradient never collide in the page. */
export const uniqueIds = replaceIDs
