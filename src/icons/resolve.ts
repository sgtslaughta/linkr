import { isSafeIcon, originOf } from '../model/iconUrl'
import type { Link, Settings } from '../model/types'
import { hostOf } from '../model/url'
import { isGlyphId, normGlyphId } from '../model/glyphId'
import { clearMiss, isMissed, recordMiss } from './iconMiss'
import { labelVariants, usable } from './hostLabels'
import { bumpIconSets, logoByHost } from './sets'

export type IconSpec =
  | { kind: 'emoji'; value: string }
  | { kind: 'lucide'; name: string }
  /** A bundled set id drawn by <Glyph>: `logos:`, `fun:`, `mono:`; `fallback` shows while its chunk loads or if it fails. */
  | { kind: 'glyph'; value: string; fallback: IconSpec }
  | { kind: 'brand'; path: string; hex: string; title: string }
  /** `miss`: key for the failed-request cache (iconMiss.ts); absent for stored icons. */
  | { kind: 'img'; src: string; fallback: IconSpec; miss?: string }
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
    bumpIconSets()
  })
  return loaded
}

/** Bundled brand for a `simple:` slug (any case or punctuation), once loadBrands() has run. */
export const brandBySlug = (slug: string): Brand | undefined => brands.get(norm(slug))
/** Every loaded brand, keyed by normalised slug. */
export const allBrands = (): ReadonlyMap<string, Brand> => brands

function brandByHost(host: string): Brand | undefined {
  const labels = host.split('.')
  // the registrable label first (play.rust-lang.org -> rust-lang -> rust), then the other labels bar generic ones (www, app, co...)
  const names = labels.length > 1 ? [...labelVariants(labels[labels.length - 2]), ...labels.slice(0, -2).filter(usable)] : labels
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

/** Failed / loaded <img> reports (LinkIcon): remember or forget the request behind `spec`. */
export const noteImg = (spec: IconSpec, ok: boolean): void => {
  if (spec.kind === 'img' && spec.miss) (ok ? clearMiss : recordMiss)(spec.miss)
}

export function resolveIcon(link: Link, iconService: Settings['iconService'], online: boolean): IconSpec {
  const host = hostOf(link.url)
  const auto = (): IconSpec => {
    const rest = site()
    const logo = logoByHost(host)
    return logo ? { kind: 'glyph', value: `logos:${logo}`, fallback: rest } : rest
  }
  /** brand, then the site's favicon, then the letter: never waits for the logos chunk */
  const site = (): IconSpec => {
    const brand = brandByHost(host)
    if (brand) return brand
    const letter = letterIcon(host, link)
    const origin = originOf(link.url)
    if (!online || !origin || iconService === 'none') return letter
    const svc = serviceUrl(iconService, host)
    const svcKey = `${iconService}:${host}`
    const fallback: IconSpec = svc && !isMissed(svcKey) ? { kind: 'img', src: svc, fallback: letter, miss: svcKey } : letter
    return isMissed(host) ? fallback : { kind: 'img', src: `${origin}/favicon.ico`, fallback, miss: host }
  }
  const icon = normGlyphId(link.icon?.trim() ?? '')
  if (!icon) return auto()
  if (icon.startsWith('lucide:')) return { kind: 'lucide', name: icon.slice(7) }
  if (icon.startsWith('simple:')) return brands.get(norm(icon.slice(7))) ?? auto()
  if (/^(logos|fun|mono):/.test(icon)) return isGlyphId(icon) ? { kind: 'glyph', value: icon, fallback: auto() } : auto()
  if (/^[a-z][a-z0-9+.-]*:/i.test(icon)) {
    // Stored icons may exceed a fresh capture (isSafeImageUrl still caps data: at 3 MB). `none`: no requests.
    const ok = isSafeIcon(icon, link.url, Infinity) && (iconService !== 'none' || icon.startsWith('data:'))
    return ok ? { kind: 'img', src: icon, fallback: auto() } : auto()
  }
  return { kind: 'emoji', value: icon }
}
