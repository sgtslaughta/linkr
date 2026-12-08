/** Pure image-URL checks shared by the model, the add route, the icon renderer and themes. No DOM or storage. */

/** A base64 raster data: URL. Never SVG (it can carry script). */
export const DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp|avif);base64,[a-z0-9+/=]+$/i
/** Longest data: icon accepted from the bookmarklet (~8 KB of image). */
export const ICON_DATA_MAX = 11_000
/** Longest data: image accepted anywhere. */
export const DATA_IMAGE_MAX = 3_000_000
const URL_BREAK = /["'\\\s<>]/

/** The http(s) origin of a URL (scheme, host and port kept), or '' for other schemes and bad URLs. */
export function originOf(url: string): string {
  try {
    const u = new URL(url)
    return /^https?:$/.test(u.protocol) ? u.origin : ''
  } catch {
    return ''
  }
}

/** A well-formed http(s) icon URL, whatever its origin: kept in the file even where it is not shown. */
export const isRemoteIcon = (u: string): boolean => isSafeIcon(u, u)

/** A card preview: an icon-safe image, or (when `remote`) any well-formed http(s) URL. */
export const isSafePreview = (u: string, linkUrl: string, remote: boolean, maxData = DATA_IMAGE_MAX): boolean =>
  isSafeIcon(u, linkUrl, maxData) || (remote && !/^data:/i.test(u) && isRemoteIcon(u))

/**
 * The one icon-image check (add route, YAML, renderer): a base64 raster data: URL shorter than maxData,
 * or an http(s) URL on the link's own origin (scheme, host and port). Icons come from untrusted input, so
 * a remote icon on another origin (a tracker, a CDN off the airgap) is refused, as is one with no link.
 * Never SVG, blob:, javascript: or any other scheme.
 */
export function isSafeIcon(u: string, linkUrl?: string, maxData = ICON_DATA_MAX): boolean {
  if (typeof u !== 'string') return false
  if (/^data:/i.test(u)) return u.length < Math.min(maxData, DATA_IMAGE_MAX) && DATA_IMAGE.test(u)
  if (!/^https?:\/\//i.test(u) || URL_BREAK.test(u)) return false
  const origin = linkUrl ? originOf(linkUrl) : ''
  return origin !== '' && originOf(u) === origin
}
