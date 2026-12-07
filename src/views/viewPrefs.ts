import { create } from 'zustand'
import { compactTable, normTable, type TableSettings } from '../model/tableSettings'
import { useSources } from '../storage/connect'
import type { Layout } from '../theme/types'
import { isViewId, type ViewId } from './registry'

/**
 * What a read-only library (the sample, a URL source) can't keep in its YAML: the view, density and table
 * state, remembered on this device per library. A writable library keeps them in its YAML instead.
 */
export interface ViewPrefs {
  view?: ViewId
  density?: Layout['density']
  table?: TableSettings
}

export const viewPrefsKey = (lib: string) => `linkr:view-prefs:${lib}`
const DENSITIES: readonly string[] = ['compact', 'comfortable', 'spacious']

/** The id of the library on screen: the active source, else the sample. */
export const currentLib = () => useSources.getState().activeId ?? 'sample'

/**
 * What was parsed from localStorage, per `cache` object (a reset starts over): a render reads the same
 * object every time, or `useTable` would return a new sort/filters each render and TableView would loop.
 */
const parsed = new WeakMap<object, Map<string, ViewPrefs>>()

/** Stored text is untrusted: bad JSON or unknown values are dropped, valid parts kept. */
export function readViewPrefs(lib: string): ViewPrefs {
  const { cache } = useViewPrefs.getState()
  if (cache[lib]) return cache[lib]
  let seen = parsed.get(cache)
  if (!seen) parsed.set(cache, (seen = new Map()))
  const hit = seen.get(lib)
  if (hit) return hit
  const out: ViewPrefs = {}
  seen.set(lib, out)
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(viewPrefsKey(lib)) ?? 'null')
    if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
      const r = raw as Record<string, unknown>
      if (isViewId(r.view)) out.view = r.view
      if (typeof r.density === 'string' && DENSITIES.includes(r.density)) out.density = r.density as Layout['density']
      const table = normTable(r.table, () => {})
      if (table) out.table = table
    }
  } catch {
    /* unreadable: no prefs */
  }
  return out
}

/** `cache` holds what was read or written this page, so a render never hits localStorage twice. */
export const useViewPrefs = create<{ cache: Record<string, ViewPrefs> }>(() => ({ cache: {} }))

/** Merge `patch` into the library's prefs (an undefined part removes it) and store it on this device. */
export function setViewPrefs(lib: string, patch: Partial<ViewPrefs>): void {
  const next = { ...readViewPrefs(lib), ...patch }
  for (const k of Object.keys(next) as (keyof ViewPrefs)[]) if (next[k] === undefined) delete next[k]
  useViewPrefs.setState((s) => ({ cache: { ...s.cache, [lib]: next } }))
  try {
    localStorage.setItem(viewPrefsKey(lib), JSON.stringify({ ...next, table: next.table && compactTable(next.table) }))
  } catch {
    /* private mode / quota: kept for this session */
  }
}

/** The prefs of the library on screen (reacts to writes and to a library switch). */
export function useCurrentPrefs(): ViewPrefs {
  const lib = useSources((s) => s.activeId) ?? 'sample'
  useViewPrefs((s) => s.cache[lib]) // re-render on a write
  return readViewPrefs(lib)
}
