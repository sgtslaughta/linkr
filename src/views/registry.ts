import { Columns3, LayoutGrid, PanelsTopLeft, Table2, type LucideIcon } from 'lucide-react'
import { findGroup } from '../model/tree'
import type { Collection, Id } from '../model/types'

export type ViewId = 'cards' | 'table' | 'start' | 'miller'

export interface ViewDef {
  id: ViewId
  label: 'Cards' | 'Table' | 'Start' | 'Columns'
  icon: LucideIcon
  /** Built and routable. Unbuilt views show as cards; their stored value is kept. */
  available: boolean
}

export const VIEWS: ViewDef[] = [
  { id: 'cards', label: 'Cards', icon: LayoutGrid, available: true },
  { id: 'table', label: 'Table', icon: Table2, available: false },
  { id: 'start', label: 'Start', icon: PanelsTopLeft, available: false },
  { id: 'miller', label: 'Columns', icon: Columns3, available: false },
]

const isViewId = (v: unknown): v is ViewId => VIEWS.some((d) => d.id === v)

/** The group's own view (never inherited), else the library's, else cards. Unknown values are cards. */
export function effectiveView(c: Collection, groupId: Id | null): ViewId {
  const g = groupId ? findGroup(c, groupId) : undefined
  const v = g?.view ?? c.settings.view ?? 'cards'
  return isViewId(v) ? v : 'cards'
}

/** Store the choice on the selected group, or on settings with no group. Call inside one store.edit. */
export function rememberView(draft: Collection, groupId: Id | null, v: ViewId): void {
  const g = groupId ? findGroup(draft, groupId) : undefined
  if (g) g.view = v
  else draft.settings.view = v
}

/** The view to render: unbuilt views fall back to cards. */
export const routeView = (v: ViewId): ViewId => (VIEWS.find((d) => d.id === v)?.available ? v : 'cards')
