import { Columns3, LayoutGrid, PanelsTopLeft, Table2, type LucideIcon } from 'lucide-react'
import type { Collection, Group } from '../model/types'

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
  { id: 'table', label: 'Table', icon: Table2, available: true },
  // labels swapped from the ids (saved prefs keep the ids): `start` is the vertical columns view, `miller` the drill-down
  { id: 'start', label: 'Columns', icon: Columns3, available: true },
  { id: 'miller', label: 'Start', icon: PanelsTopLeft, available: true },
]

export const isViewId = (v: unknown): v is ViewId => VIEWS.some((d) => d.id === v)

/** The library's view, else cards. Unknown values are cards. A group's old `view` is ignored. */
export const effectiveView = (c: Collection): ViewId => (isViewId(c.settings.view) ? c.settings.view : 'cards')

/** Store the choice on settings and drop every per-group override (older files). Call inside one store.edit. */
export function rememberView(draft: Collection, v: ViewId): void {
  draft.settings.view = v
  const clear = (gs: Group[]) =>
    gs.forEach((g) => {
      delete g.view
      clear(g.groups)
    })
  clear(draft.groups)
}

/** The view to render: unbuilt views fall back to cards. */
export const routeView = (v: ViewId): ViewId => (VIEWS.find((d) => d.id === v)?.available ? v : 'cards')
