import { create } from 'zustand'
import { collectLinks } from '../../model/tree'
import type { Group, Id } from '../../model/types'

/** Per device: subgroup sections the user opened or shut in the Columns view, by group id. */
export const SECTIONS_KEY = 'linkr:column-sections'
/** Entries kept; the oldest go first. */
export const SECTIONS_MAX = 500
const ID = /^[\w-]{1,64}$/

/** The stored map, prototype-safe: only own `id → boolean` entries with plain ids survive, at most SECTIONS_MAX. */
export function parseSections(raw: string | null): Map<Id, boolean> {
  const out = new Map<Id, boolean>()
  try {
    const v: unknown = JSON.parse(raw ?? 'null')
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out
    for (const [k, b] of Object.entries(v)) if (ID.test(k) && typeof b === 'boolean') out.set(k, b)
  } catch {
    // unreadable: start over
  }
  return new Map([...out].slice(-SECTIONS_MAX))
}

const load = () => {
  try {
    return parseSections(localStorage.getItem(SECTIONS_KEY))
  } catch {
    return new Map<Id, boolean>()
  }
}

export const useSections = create<{ open: ReadonlyMap<Id, boolean> }>(() => ({ open: load() }))

/** Re-read the device's choices (tests, another library). */
export const reloadSections = () => useSections.setState({ open: load() })

/** Open or shut sections, remembered on this device. */
export function setSections(ids: Id[], open: boolean) {
  const next = new Map(useSections.getState().open)
  for (const id of ids) {
    next.delete(id) // re-inserted last: the newest choice survives the cap
    next.set(id, open)
  }
  const kept = new Map([...next].slice(-SECTIONS_MAX))
  useSections.setState({ open: kept })
  try {
    localStorage.setItem(SECTIONS_KEY, JSON.stringify(Object.fromEntries(kept)))
  } catch {
    // storage full or blocked: the choice lasts this session
  }
}

/** Deep sections (depth ≥ 2) and big ones (over 8 links) start shut. `depth`: 1 for a column's own subgroups. */
export const opensByDefault = (g: Group, depth: number) => depth < 2 && collectLinks(g, true).length <= 8

export const isSectionOpen = (open: ReadonlyMap<Id, boolean>, g: Group, depth: number) => open.get(g.id) ?? opensByDefault(g, depth)

/** Every section under `groups`, with its depth. */
export function sectionsUnder(groups: Group[], depth = 1): { g: Group; depth: number }[] {
  return groups.flatMap((g) => [{ g, depth }, ...sectionsUnder(g.groups, depth + 1)])
}
