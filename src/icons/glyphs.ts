import { icons } from 'lucide-react'
import { allBrands, loadBrands } from './resolve'
import { loadSet, setNames, setStatus, type SetId } from './sets'

/** Bundled glyphs only (lucide, plus local lazy chunks for brands, logos and emoji): Linkr runs airgapped. */
export interface Glyph { value: string; label: string }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Lucide names in kebab case ('AArrowDown' -> 'a-arrow-down'); lucideIcon() maps them back. */
export const LUCIDE = Object.keys(icons).map((k) =>
  k.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])(?=[A-Z])/g, '$1-').toLowerCase(),
)
const lucide: Glyph[] = LUCIDE.map((n) => ({ value: `lucide:${n}`, label: n }))

/** Load the bundled simple-icons chunk (the same one resolveIcon uses, so no extra download). */
export const loadGlyphBrands = loadBrands

let brandCache: { size: number; list: Glyph[] } | undefined
function brandGlyphs(): Glyph[] {
  const m = allBrands()
  if (brandCache?.size !== m.size) brandCache = { size: m.size, list: [...m].map(([slug, b]) => ({ value: `simple:${slug}`, label: b.title })) }
  return brandCache.list
}

const setCache: Partial<Record<SetId, Glyph[]>> = {}
const setGlyphs = (id: SetId) => (): Glyph[] => {
  const names = setNames(id)
  if (setCache[id]?.length !== names.length) setCache[id] = names.map((n) => ({ value: `${id}:${n}`, label: n }))
  return setCache[id]!
}

/** Load every lazy set the picker browses (brands, logos, emoji); each is its own chunk. */
export const loadAllGlyphs = (): Promise<unknown> => Promise.all([loadBrands().catch(() => {}), loadSet('logos'), loadSet('fun')])
/** Lazy sets still on their way, by label (the picker shows "Loading…" for them). */
export const pendingSets = (): string[] => SOURCES.filter((s) => s.set && /idle|loading/.test(setStatus(s.set))).map((s) => s.label)
/** Lazy sets whose chunk failed to load (the picker offers a retry). */
export const failedSets = (): GlyphSource[] => SOURCES.filter((s) => s.set && setStatus(s.set) === 'failed')

/** Browsable glyph sets, in display order. A new set only appends a source here. */
export interface GlyphSource { id: string; label: string; glyphs(): Glyph[]; set?: SetId }
export const SOURCES: GlyphSource[] = [
  { id: 'lucide', label: 'Glyphs (Lucide)', glyphs: () => lucide },
  { id: 'simple', label: 'Brands (Simple Icons)', glyphs: brandGlyphs },
  { id: 'logos', label: 'Logos (full colour)', glyphs: setGlyphs('logos'), set: 'logos' },
  { id: 'fun', label: 'Fun (Fluent Emoji)', glyphs: setGlyphs('fun'), set: 'fun' },
]

export interface GlyphSection { id: string; label: string; glyphs: Glyph[] }
/** Every bundled glyph, grouped by source; sets not loaded yet are left out. */
export const glyphSections = (): GlyphSection[] =>
  SOURCES.map((s) => ({ id: s.id, label: s.label, glyphs: s.glyphs() })).filter((s) => s.glyphs.length)

/** Glyphs with their normalised names, rebuilt only when a lazy set lands. */
type Entry = { g: Glyph; names: string[] }
let index: { key: string; all: Entry[] } | undefined
function entries(): Entry[] {
  const all = SOURCES.flatMap((s) => s.glyphs())
  const key = String(all.length)
  if (index?.key !== key) index = { key, all: all.map((g) => ({ g, names: [norm(g.label), norm(g.value.slice(g.value.indexOf(':') + 1))] })) }
  return index.all
}

/** Bundled glyphs matching `q` (names, brand slugs and titles): exact, then prefix, then substring. `fun:x` searches one set. */
export function searchGlyphs(q: string, limit = Infinity): Glyph[] {
  const set = new RegExp(`^\\s*(${SOURCES.map((s) => s.id).join('|')}):`, 'i').exec(q)
  const all = set ? entries().filter((e) => e.g.value.startsWith(`${set[1].toLowerCase()}:`)) : entries()
  const k = norm(set ? q.slice(set[0].length) : q)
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
