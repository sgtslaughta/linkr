import type { ThemeSettings } from '../theme/types'
import type { ViewId } from '../views/registry'
import type { TableSettings } from './tableSettings'
export type Id = string

/** Parent id of top-level groups (e.g. `TrashEntry.from` for a root group). */
export const ROOT = '__root__'
export type SortKey = 'manual' | 'title' | 'added' | 'updated' | 'domain'

export interface Link {
  id: Id
  url: string
  title: string
  short?: string
  desc?: string
  notes?: string
  tags?: string[]
  type?: string
  icon?: string
  color?: string | null
  pinned?: boolean
  archived?: boolean
  preview?: string | null
  source?: string
  added: string
  updated: string
  [k: string]: unknown
}

export interface Group {
  id: Id
  name: string
  icon?: string
  color?: string
  desc?: string
  /** Older files only: the view is library-wide (settings.view); this is kept in the file but ignored. */
  view?: ViewId
  sort?: SortKey
  added: string
  updated: string
  links: Link[]
  groups: Group[]
  [k: string]: unknown
}

export interface TypeDef {
  id: string
  name: string
  icon?: string
  color?: string
  domains?: string[]
}

export interface Settings {
  openTabsConfirmAbove: number
  autosave: boolean
  /** direct: the site's own /favicon.ico (default, airgap-safe). duckduckgo/google: opt-in third-party fallback. none: no icon requests. */
  iconService: 'direct' | 'duckduckgo' | 'google' | 'none'
  types: TypeDef[]
  tags: Record<string, { color?: string }>
  shortcuts: Record<string, string>
  theme: ThemeSettings
  /** The view for every group, set by the view switcher. Unknown values show as cards. */
  view?: ViewId
  smart: { id: string; name: string; query: string }[]
  /** Table view columns: widths, sort, filters. Global (all groups share it); absent until changed. */
  table?: TableSettings
  [k: string]: unknown
}

export interface TrashEntry {
  item: Link | Group
  from: Id
  deleted: string
}

export interface Collection {
  version: number
  settings: Settings
  groups: Group[]
  trash: TrashEntry[]
  [k: string]: unknown
}

/**
 * File format version. 2: settings equal to their default are no longer written, and the iconService
 * default became `direct` (v1 files wrote `duckduckgo` for everyone, so it is migrated on load).
 * Files with a higher version open read-only.
 */
export const FORMAT_VERSION = 2

export const DEFAULT_SETTINGS: Settings = {
  openTabsConfirmAbove: 3,
  autosave: true,
  iconService: 'direct',
  types: [],
  tags: {},
  shortcuts: {},
  theme: {},
  smart: [],
}

export function emptyCollection(): Collection {
  return {
    version: FORMAT_VERSION,
    settings: structuredClone(DEFAULT_SETTINGS),
    groups: [],
    trash: [],
  }
}
