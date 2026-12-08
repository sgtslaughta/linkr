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

/** Just the icon data (not the packages' index, which also pulls in info.json). Replaceable in tests. */
export const IMPORTS: Record<SetId, () => Promise<{ default: unknown }>> = {
  logos: () => import('@iconify-json/logos/icons.json'),
  fun: () => import('@iconify-json/fluent-emoji-flat/icons.json'),
}
const ready: Partial<Record<SetId, Ready>> = {}
const loads: Partial<Record<SetId, Promise<void>>> = {}
const failed = new Set<SetId>()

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

/** Load a set once; a failed load is reported by setStatus and can be retried by calling again. Never throws. */
export function loadSet(id: SetId): Promise<void> {
  if (ready[id]) return Promise.resolve()
  loads[id] ??= Promise.all([import('./iconify'), IMPORTS[id]()])
    .then(([lib, m]) => {
      const data = m.default as IconifyJSON
      ready[id] = { lib, data, names: lib.namesOf(data) }
      failed.delete(id)
    })
    .catch(() => {
      failed.add(id)
      delete loads[id]
    })
    .finally(bumpIconSets)
  bumpIconSets()
  return loads[id]
}
/** idle: never asked; loading: on its way; done: loaded; failed: the chunk did not load (retry with loadSet). */
export const setStatus = (id: SetId): 'idle' | 'loading' | 'done' | 'failed' =>
  ready[id] ? 'done' : loads[id] ? 'loading' : failed.has(id) ? 'failed' : 'idle'

/** Run after the current render, when the browser is idle (big chunks never compete with first paint). */
export function whenIdle(f: () => void): void {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => f(), { timeout: 2000 })
  else setTimeout(f, 1)
}
const wanted = new Set<SetId>()
/** Ask for a set from a render path: idle-scheduled, once. */
export function wantSet(id: SetId): void {
  wanted.add(id)
  if (setStatus(id) === 'idle') whenIdle(() => void loadSet(id))
}
/** The sets some render has asked for, loaded or not (the screenshot runner waits for them). */
export const wantedSets = (): SetId[] => [...wanted]

/** Names in a loaded set, sorted; [] until it lands. */
export const setNames = (id: SetId): string[] => ready[id]?.names ?? []

const has = (d: IconifyJSON, n: string) => Object.hasOwn(d.icons, n) || Object.hasOwn(d.aliases ?? {}, n)
const drawn = new Map<string, SetSvg | null>()
function raw(id: SetId, name: string): SetSvg | undefined {
  const r = ready[id]
  if (!r || !has(r.data, name)) return
  const key = `${id}:${name}`
  if (!drawn.has(key)) drawn.set(key, r.lib.renderIcon(r.data, name) ?? null)
  return drawn.get(key) ?? undefined
}

/** Does every opaque colour of the icon fall under 3:1 on the ground? Unknown grounds or colours never fail. */
function vanishes(colors: string[], ground: string): boolean {
  const ratios = colors.map((c) => contrast(c, ground))
  return ratios.length > 0 && ratios.every((r) => r > 0 && r < 3)
}

const inked = new Map<string, SetSvg | undefined>()
/**
 * An icon drawn for this ground: when its colours vanish (a black mark in dark mode), its -dark/-light variant
 * if that one shows, else the vanishing colours become currentColor (the text colour, which follows the mode).
 * Undefined while the set loads, when it failed, or for an unknown name. Stable per (name, ground).
 */
export function setIcon(id: SetId, name: string, ground = ''): SetSvg | undefined {
  const n = name.toLowerCase()
  const svg = raw(id, n)
  // only one- or two-colour marks: emoji and full-colour art are drawn for any ground and must not turn grey
  if (!svg || id === 'fun' || svg.colors.length > 2 || !vanishes(svg.colors, ground)) return svg
  const key = `${id}:${n}@${ground}`
  if (!inked.has(key)) inked.set(key, variant(id, n, svg, ground))
  return inked.get(key)
}
function variant(id: SetId, name: string, svg: SetSvg, ground: string): SetSvg {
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

let lookup: ((host: string) => string | undefined) | undefined
let indexLoad: Promise<void> | undefined
/** Load the small host -> logo index chunk (logoHost.ts), not the logos themselves. */
export function loadLogoIndex(): Promise<void> {
  indexLoad ??= import('./logoHost')
    .then((m) => void (lookup = m.logoFor))
    .catch(() => void (indexLoad = undefined))
    .finally(bumpIconSets)
  return indexLoad
}

/** A square full-colour logo for a public site's registrable domain (`github.com` -> `github-icon`), once indexed. */
export const logoByHost = (host: string): string | undefined => lookup?.(host)
