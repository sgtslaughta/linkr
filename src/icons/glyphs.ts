import { icons } from 'lucide-react'

/** Bundled glyphs only (lucide + the local simple-icons chunk): Linkr runs airgapped, nothing is fetched. */
export interface Glyph { value: string; label: string }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Lucide names in kebab case ('AArrowDown' -> 'a-arrow-down'); lucideIcon() maps them back. */
export const LUCIDE = Object.keys(icons).map((k) =>
  k.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])(?=[A-Z])/g, '$1-').toLowerCase(),
)
const lucide: Glyph[] = LUCIDE.map((n) => ({ value: `lucide:${n}`, label: n }))

/** Brand paths by normalised slug, the same key resolveIcon uses for `simple:` values. */
const brands = new Map<string, { title: string; path: string }>()
let loaded: Promise<void> | undefined

/** Load the bundled simple-icons chunk (shared with resolve.ts's import, so no extra download). */
export function loadGlyphBrands(): Promise<void> {
  loaded ??= import('simple-icons').then((mod) => {
    for (const i of Object.values(mod) as { slug?: string; title?: string; path?: string }[])
      if (i && i.slug && i.path) brands.set(norm(i.slug), { title: i.title ?? i.slug, path: i.path })
  })
  return loaded
}

export const brandPath = (slug: string) => brands.get(slug)?.path

/** Bundled glyphs matching `q` (lucide names, brand slugs and titles): exact, then prefix, then substring. */
type Entry = { g: Glyph; names: string[] }
let index: { size: number; all: Entry[] } | undefined
/** Glyphs with their normalised names, rebuilt only when the brand chunk lands. */
function entries(): Entry[] {
  if (index?.size !== brands.size) {
    const all = [...lucide, ...[...brands].map(([slug, b]) => ({ value: `simple:${slug}`, label: b.title }))]
    index = { size: brands.size, all: all.map((g) => ({ g, names: [norm(g.label), norm(g.value.slice(g.value.indexOf(':') + 1))] })) }
  }
  return index.all
}

export function searchGlyphs(q: string, limit = 120): Glyph[] {
  const all = entries()
  const k = norm(q.replace(/^\s*(lucide|simple):/i, ''))
  if (!k) return q.trim() ? [] : all.slice(0, limit).map((e) => e.g)
  const score = ({ names }: Entry) =>
    names.some((n) => n === k) ? 0 : names.some((n) => n.startsWith(k)) ? 1 : names.some((n) => n.includes(k)) ? 2 : 3
  return all
    .map((e) => ({ g: e.g, s: score(e) }))
    .filter((x) => x.s < 3)
    .sort((a, b) => a.s - b.s || a.g.label.length - b.g.label.length)
    .slice(0, limit)
    .map((x) => x.g)
}
