import { get, set } from 'idb-keyval'
import { DATA_IMAGE, DATA_IMAGE_MAX } from '../model/iconUrl'
import { isSafeTokenValue } from './tokens'
import type { Background } from './types'

/** Custom properties BackgroundLayer sets on <html> (applyTheme leaves them alone). */
export const BG_VARS = ['--bg-layer', '--bg-blur', '--bg-dim', '--bg-tint'] as const
export type BgVars = Record<(typeof BG_VARS)[number], string>

const MAX_LOCAL = 8 * 1024 * 1024
const LOCAL_ID = /^bg_[a-z0-9]{8}$/
const RASTER = /^image\/(png|jpeg|gif|webp|avif)$/
/** Anything that could close or extend url("…"). */
const BREAKS_URL = /["'\\()\s]/
const GRADIENT = /^(linear|radial|conic)-gradient\(/
const GRADIENT_BAD = /[;{}<>@"'\\]|\/\*|\burl|image-set|src\(|expression\(|javascript:/i
/** Object URLs minted by loadLocalBackground: the only blob: URLs a background may use. */
const minted = new Set<string>()

/** http(s):, inline raster data:, or a blob: from loadLocalBackground. Never SVG or script. http: is for airgapped intranets (CSP img-src allows it). */
export function isSafeImageUrl(u: string): boolean {
  if (typeof u !== 'string' || u.length > DATA_IMAGE_MAX) return false
  if (DATA_IMAGE.test(u)) return true
  if (u.startsWith('blob:')) return minted.has(u)
  if (BREAKS_URL.test(u)) return false
  try {
    const p = new URL(u).protocol
    return p === 'https:' || p === 'http:'
  } catch {
    return false
  }
}

/** The "Image URL" field: an http(s) address only. data: images come through the file picker, never typed. */
export const isImageFieldUrl = (u: string): boolean => /^https?:\/\//i.test(u) && isSafeImageUrl(u)

const safeGradient = (v: string): boolean => v.length <= 500 && GRADIENT.test(v) && !GRADIENT_BAD.test(v) && v.endsWith(')')
/** A colour value only: no strings or image functions (image(), cross-fade(), …), where the engine can say. */
const isColor = (v: string): boolean =>
  isSafeTokenValue(v) && !/["']|image|fade\(|element\(|paint\(/i.test(v) && (globalThis.CSS?.supports?.('color', v) ?? true)
const clamp = (n: unknown, min: number, max: number): number =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min

/** The CSS value of the background layer, or 'none' when the background is unusable. */
function layerOf(bg: Background, localUrl?: string): string {
  const v = bg.value ?? ''
  switch (bg.kind) {
    case 'solid':
      return v && isColor(v) ? v : 'none'
    case 'gradient':
      return safeGradient(v) ? v : 'none'
    case 'image':
      // isSafeImageUrl already excludes `"`, `\` and newlines, so the quoted url cannot be closed.
      return isSafeImageUrl(v) ? `url("${v}")` : 'none'
    case 'local':
      return localUrl && LOCAL_ID.test(v) && isSafeImageUrl(localUrl) ? `url("${localUrl}")` : 'none'
    default:
      return 'none'
  }
}

export function backgroundVars(bg: Background, localUrl?: string): BgVars {
  return {
    '--bg-layer': layerOf(bg, localUrl),
    '--bg-blur': `${clamp(bg.blur, 0, 40)}px`,
    '--bg-dim': String(clamp(bg.dim, 0, 0.9)),
    '--bg-tint': bg.tint && isColor(bg.tint) ? bg.tint : 'transparent',
  }
}

/**
 * Validate a resolved background: invalid -> none plus an issue. A local id is only checked for shape;
 * an id missing on this device simply shows nothing (no issue: it is expected on other devices).
 */
export function checkBackground(bg: Background): { bg: Background; issue?: string } {
  if (bg.kind === 'none') return { bg }
  const ok = bg.kind === 'local' ? LOCAL_ID.test(bg.value ?? '') : layerOf(bg) !== 'none'
  return ok ? { bg } : { bg: { kind: 'none' }, issue: `Background ignored: unsafe or invalid ${bg.kind}` }
}

/** Store an image on this device only (idb `bg:<id>`); its id belongs in the device theme, never the library. */
export async function saveLocalBackground(file: File): Promise<string> {
  if (file.size > MAX_LOCAL) throw new Error('Image is larger than 8 MB')
  if (!RASTER.test(file.type)) throw new Error('Use a PNG, JPEG, GIF, WebP or AVIF image')
  // 252 = 7 * 36: drop the top bytes so every base36 digit is equally likely.
  let id = 'bg_'
  while (id.length < 11) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 252 && id.length < 11) id += (b % 36).toString(36)
  // Bytes + type rather than a Blob: plain data survives every structured-clone implementation.
  await set(`bg:${id}`, { type: file.type, data: await file.arrayBuffer() })
  return id
}

/** An object URL for a stored image, or null if this device has none. Release it with revokeLocalBackground. */
export async function loadLocalBackground(id: string): Promise<string | null> {
  if (!LOCAL_ID.test(id)) return null
  try {
    const v = await get<{ type?: unknown; data?: unknown }>(`bg:${id}`)
    if (!v || typeof v.type !== 'string' || !RASTER.test(v.type) || Object.prototype.toString.call(v.data) !== '[object ArrayBuffer]') return null
    const url = URL.createObjectURL(new Blob([v.data as ArrayBuffer], { type: v.type }))
    minted.add(url)
    return url
  } catch {
    return null
  }
}

export function revokeLocalBackground(url: string): void {
  minted.delete(url)
  URL.revokeObjectURL(url)
}
