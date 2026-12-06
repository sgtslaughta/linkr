import { useSyncExternalStore } from 'react'
import type { IconifyJSON } from '@iconify/types'
import { contrast } from '../theme/contrast'
import type { SetSvg } from './iconify'

/**
 * Bundled iconify sets, each a lazy local chunk (Linkr runs airgapped): full-colour logos and Fluent Emoji.
 * Components re-render through useIconSets() when a set (or the simple-icons brands) lands.
 */
export type SetId = 'logos' | 'fun'
type Lib = typeof import('./iconify')
interface Ready { lib: Lib; data: IconifyJSON; names: string[] }

/** Just the icon data (not the packages' index, which also pulls in info.json). */
const IMPORTS: Record<SetId, () => Promise<{ default: unknown }>> = {
  logos: () => import('@iconify-json/logos/icons.json'),
  fun: () => import('@iconify-json/fluent-emoji-flat/icons.json'),
}
const ready: Partial<Record<SetId, Ready>> = {}
const loads: Partial<Record<SetId, Promise<void>>> = {}
const settled = new Set<SetId>()

let version = 0
const subs = new Set<() => void>()
/** Tell subscribers an icon set has landed. */
export function bumpIconSets(): void {
  version++
  for (const f of subs) f()
}
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))
/** Re-render when any lazy icon set lands; the value is a change counter. */
export const useIconSets = (): number => useSyncExternalStore(subscribe, () => version, () => version)

/** Load a set once; a failed load leaves it empty (icons fall back), never throws. */
export function loadSet(id: SetId): Promise<void> {
  loads[id] ??= Promise.all([import('./iconify'), IMPORTS[id]()])
    .then(([lib, m]) => {
      const data = m.default as IconifyJSON
      ready[id] = { lib, data, names: lib.namesOf(data) }
    })
    .catch(() => {})
    .finally(() => (settled.add(id), bumpIconSets()))
  return loads[id]
}
/** idle: never asked; loading: on its way; done: loaded (or failed and left empty). */
export const setStatus = (id: SetId): 'idle' | 'loading' | 'done' => (settled.has(id) ? 'done' : loads[id] ? 'loading' : 'idle')

/** Names in a loaded set, sorted; [] until it lands. */
export const setNames = (id: SetId): string[] => ready[id]?.names ?? []

const drawn = new Map<string, SetSvg | null>()
function raw(id: SetId, name: string): SetSvg | undefined {
  const r = ready[id]
  if (!r) return
  const key = `${id}:${name}`
  if (!drawn.has(key)) drawn.set(key, r.lib.renderIcon(r.data, name) ?? null)
  return drawn.get(key) ?? undefined
}

/** Does every opaque colour of the icon fall under 3:1 on the ground? Unknown grounds or colours never fail. */
function vanishes(colors: string[], ground: string): boolean {
  const ratios = colors.map((c) => contrast(c, ground))
  return ratios.length > 0 && ratios.every((r) => r > 0 && r < 3)
}

/**
 * An icon drawn for this ground: when its colours vanish (a black mark in dark mode), its -dark/-light variant
 * if that one shows, else the vanishing colours become currentColor (the text colour, which follows the mode).
 */
export function setIcon(id: SetId, name: string, ground = ''): SetSvg | undefined {
  const svg = raw(id, name.toLowerCase())
  // only one- or two-colour marks: emoji and full-colour art are drawn for any ground and must not turn grey
  if (!svg || id === 'fun' || svg.colors.length > 2 || !vanishes(svg.colors, ground)) return svg
  for (const v of [`${name}-dark`, `${name}-light`, name.replace(/-icon$/, '') + '-icon-dark']) {
    const alt = v !== name ? raw(id, v) : undefined
    if (alt && !vanishes(alt.colors, ground)) return alt
  }
  const body = svg.body.replace(/(fill|stroke|stop-color)="([^"]+)"/g, (m, k: string, c: string) =>
    svg.colors.includes(c.toLowerCase()) ? `${k}="currentColor"` : m,
  )
  return { ...svg, body, fill: 'currentColor' }
}

/** Fresh ids for one drawn copy (gradients, masks); identity when the icon has none. */
export const withUniqueIds = (svg: SetSvg, id: SetId): string => (svg.ids ? ready[id]!.lib.uniqueIds(svg.body) : svg.body)

/** A square-ish full-colour logo for a site host (`github.com` -> `github-icon`), once logos are loaded. */
export function logoByHost(host: string): string | undefined {
  const r = ready.logos
  if (!r) return
  const labels = host.toLowerCase().split('.')
  const names = labels.length > 1 ? [labels[labels.length - 2], ...labels.slice(0, -1)] : labels
  for (const n of names.map((s) => s.replace(/[^a-z0-9-]/g, ''))) {
    for (const c of [`${n}-icon`, n, n.replace(/-/g, '')]) {
      const i = r.data.icons[c] ?? (r.data.aliases?.[c] && r.data.icons[r.data.aliases[c].parent])
      if (!i) continue
      const w = i.width ?? r.data.width ?? 16
      const h = i.height ?? r.data.height ?? 16
      if (Math.max(w, h) / Math.min(w, h) <= 1.5) return c // wordmarks are too wide for a square slot
    }
  }
}
