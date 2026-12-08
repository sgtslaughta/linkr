/** Color math for the color picker: hex ↔ rgb ↔ hsv. Hue 0–360, saturation and value 0–1. */
export interface Rgb { r: number; g: number; b: number }
export interface Hsv { h: number; s: number; v: number }

const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi)

/** `#RGB`, `#RRGGBB` or `#RRGGBBAA` (alpha dropped) as rgb, else null. */
export function parseHex(v: string): Rgb | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(v.trim())
  if (!m) return null
  const s = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]
  return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) }
}

export const rgbToHex = ({ r, g, b }: Rgb): string => '#' + [r, g, b].map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('').toUpperCase()

/** Hex or `rgb()`/`rgba()` (comma or space syntax) as `#RRGGBB`; any other syntax is null. */
export function toHex(v: string): string | null {
  const hex = parseHex(v)
  if (hex) return rgbToHex(hex)
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/i.exec(v.trim())
  return m ? rgbToHex({ r: +m[1], g: +m[2], b: +m[3] }) : null
}

export function hexToHsv(v: string): Hsv | null {
  const c = parseHex(v)
  if (!c) return null
  const [r, g, b] = [c.r / 255, c.g / 255, c.b / 255]
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max }
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const [hh, ss, vv] = [(((h % 360) + 360) % 360) / 60, clamp(s, 0, 1), clamp(v, 0, 1)]
  const f = (n: number) => {
    const k = (n + hh) % 6
    return vv - vv * ss * clamp(Math.min(k, 4 - k), 0, 1)
  }
  return rgbToHex({ r: f(5) * 255, g: f(3) * 255, b: f(1) * 255 })
}

const round2 = (x: number) => Math.round(clamp(x, 0, 1) * 100) / 100

/** The alpha of `rgba()`/`rgb(… / a)` (number or %) or `#RRGGBBAA`, to 2 places; 1 for anything else. */
export function alphaOf(v: string): number {
  const t = v.trim()
  const hex8 = /^#[0-9a-f]{6}([0-9a-f]{2})$/i.exec(t)
  if (hex8) return round2(parseInt(hex8[1], 16) / 255)
  const fn = /^rgba?\(\s*[\d.]+[\s,]+[\d.]+[\s,]+[\d.]+\s*[,/]\s*([\d.]+)(%?)\s*\)$/i.exec(t)
  return fn ? round2(+fn[1] / (fn[2] ? 100 : 1)) : 1
}

/** `#RRGGBB` and an alpha as `rgba(r, g, b, a)`. */
export function toRgba(hex: string, a: number): string {
  const c = parseHex(hex) ?? { r: 0, g: 0, b: 0 }
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${round2(a)})`
}
