import type { Link, Settings } from '../model/types'
import { hostOf } from '../model/url'
import { isSafeImageUrl } from '../theme/background'

/** Longest data: icon accepted from capture or import (~8 KB of image). */
export const ICON_DATA_MAX = 11_000

/** An image a link may show: https, or raster data: within ICON_DATA_MAX. Never http, SVG, blob or script. */
export function isSafeIcon(u: string): boolean {
  if (!isSafeImageUrl(u) || u.startsWith('blob:')) return false
  return !u.startsWith('data:') || u.length < ICON_DATA_MAX
}

export type IconSpec =
  | { kind: 'emoji'; value: string }
  | { kind: 'lucide'; name: string }
  | { kind: 'brand'; path: string; hex: string; title: string }
  | { kind: 'img'; src: string; fallback: IconSpec }
  | { kind: 'letter'; letter: string; color: string }

type Brand = Extract<IconSpec, { kind: 'brand' }>

const HUES = ['#E4002B', '#00A3E0', '#FFC72C', '#00B140']
const brands = new Map<string, Brand>()
let loaded: Promise<void> | undefined

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export function loadBrands(): Promise<void> {
  loaded ??= import('simple-icons').then((mod) => {
    for (const i of Object.values(mod) as { slug?: string; title?: string; path?: string; hex?: string }[]) {
      if (i && i.slug && i.path) brands.set(norm(i.slug), { kind: 'brand', path: i.path, hex: i.hex ?? '000000', title: i.title ?? i.slug })
    }
  })
  return loaded
}

/** Bundled brand for a `simple:` slug (any case or punctuation), once loadBrands() has run. */
export const brandBySlug = (slug: string): Brand | undefined => brands.get(norm(slug))
/** Every loaded brand, keyed by normalised slug. */
export const allBrands = (): ReadonlyMap<string, Brand> => brands

function brandByHost(host: string): Brand | undefined {
  const labels = host.split('.')
  const names = labels.length > 1 ? [labels[labels.length - 2], ...labels.slice(0, -1)] : labels
  for (const n of names) {
    const b = brands.get(norm(n))
    if (b) return b
  }
}

/** Stable 0..n-1 bucket for a string: letter avatars and tag colours share it. */
export function hueIndex(s: string, n = HUES.length): number {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h % n
}

function letterIcon(host: string, link: Link): IconSpec {
  const src = host || link.title || '?'
  return { kind: 'letter', letter: (src.match(/[a-z0-9]/i)?.[0] ?? '?').toUpperCase(), color: HUES[hueIndex(host)] }
}

/** Third-party icon services: opt-in only (settings.iconService). The only external hosts Linkr knows. */
function serviceUrl(service: Settings['iconService'], host: string): string | undefined {
  if (service === 'duckduckgo') return `https://icons.duckduckgo.com/ip3/${host}.ico` // offline-ok: opt-in iconService
  if (service === 'google') return `https://www.google.com/s2/favicons?domain=${host}&sz=64` // offline-ok: opt-in iconService
}

export function resolveIcon(link: Link, iconService: Settings['iconService'], online: boolean): IconSpec {
  const host = hostOf(link.url)
  const auto = (): IconSpec => {
    const brand = brandByHost(host)
    if (brand) return brand
    const letter = letterIcon(host, link)
    if (!online || !host || iconService === 'none') return letter
    const svc = serviceUrl(iconService, host)
    const fallback: IconSpec = svc ? { kind: 'img', src: svc, fallback: letter } : letter
    return { kind: 'img', src: `https://${host}/favicon.ico`, fallback }
  }
  const icon = link.icon?.trim()
  if (!icon) return auto()
  if (icon.startsWith('lucide:')) return { kind: 'lucide', name: icon.slice(7) }
  if (icon.startsWith('simple:')) return brands.get(norm(icon.slice(7))) ?? auto()
  if (/^[a-z][a-z0-9+.-]*:/i.test(icon)) return isSafeImageUrl(icon) && !icon.startsWith('blob:') ? { kind: 'img', src: icon, fallback: auto() } : auto()
  return { kind: 'emoji', value: icon }
}
