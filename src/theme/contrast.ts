type RGBA = [number, number, number, number]

/** Parses #rgb, #rrggbb, rgb()/rgba(); returns null for anything else (hsl, named, var()). */
function parse(c: string): RGBA | null {
  const s = c.trim().toLowerCase()
  let m = /^#([0-9a-f]{3})$/.exec(s)
  if (m) return [...m[1].split('').map((h) => parseInt(h + h, 16)), 1] as RGBA
  m = /^#([0-9a-f]{6})$/.exec(s)
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)).concat(1) as RGBA
  const r = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$/.exec(s)
  if (r) return [+r[1], +r[2], +r[3], r[4] === undefined ? 1 : +r[4]]
  return null
}

function lum([r, g, b]: number[]): number {
  const [R, G, B] = [r, g, b].map((v) => {
    const x = v / 255
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * R + 0.7152 * G + 0.0722 * B
}

/** A colour whose contrast can be computed and that has no transparency (#rgb, #rrggbb, rgb(), rgba(…,1)). */
export function isOpaqueColor(c: string): boolean {
  const p = parse(c)
  return !!p && p[3] === 1 && p.slice(0, 3).every((v) => v <= 255)
}

export function luminance(c: string): number {
  const p = parse(c)
  return p ? lum(p) : 0
}

/**
 * WCAG contrast ratio; an rgba fg is composited over bg (bg assumed opaque).
 * Unparsable input (hsl, named, var()) returns 0, i.e. "fails", never throws.
 */
export function contrast(fg: string, bg: string): number {
  const f = parse(fg)
  const b = parse(bg)
  if (!f || !b) return 0
  const a = f[3]
  const mixed = [0, 1, 2].map((i) => Math.round(f[i] * a + b[i] * (1 - a)))
  const l1 = lum(mixed)
  const l2 = lum(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

/** `top` composited over an opaque `bottom`, as rgb(); unparsable input is returned unchanged. */
export function flatten(top: string, bottom: string): string {
  const t = parse(top)
  const b = parse(bottom)
  if (!t || !b) return top
  const [r, g, bl] = [0, 1, 2].map((i) => Math.round(t[i] * t[3] + b[i] * (1 - t[3])))
  return `rgb(${r},${g},${bl})`
}

/** Opaque `top` at opacity `a` over an opaque `bottom`, as rgb(); null if either is unparsable. */
export function mixOver(top: string, bottom: string, a: number): string | null {
  const t = parse(top)
  const b = parse(bottom)
  if (!t || !b) return null
  const [r, g, bl] = [0, 1, 2].map((i) => Math.round(t[i] * a + b[i] * (1 - a)))
  return `rgb(${r},${g},${bl})`
}
