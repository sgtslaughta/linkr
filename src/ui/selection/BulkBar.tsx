import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Id } from '../../model/types'
import { selection, useSelection } from './store'
import { usePaneActions } from './pane'
import { Tooltip } from '../tooltip/Tooltip'

const count = (ids: ReadonlySet<Id>, of: Id[]) => of.reduce((n, id) => n + (ids.has(id) ? 1 : 0), 0)

/**
 * "4 selected · 1 hidden by filters · 2 in other groups": selected links the list doesn't show are counted
 * apart, by why. `visible`: the rows shown (after column filters); `inView`: this view's links before them;
 * `elsewhere`: what to call the rest (other groups, or outside the search).
 */
export function selectedText(ids: ReadonlySet<Id>, visible: Id[], inView: Id[] = visible, elsewhere = 'in other groups') {
  const seen = count(ids, visible)
  const here = Math.max(seen, count(ids, inView))
  const parts = [`${ids.size.toLocaleString()} selected`]
  if (here > seen) parts.push(`${(here - seen).toLocaleString()} hidden by filters`)
  if (ids.size > here) parts.push(`${(ids.size - here).toLocaleString()} ${elsewhere}`)
  return parts.join(' · ')
}

/** Announces the count politely; always mounted, so the first selection is read out too. */
export function SelectionStatus() {
  const n = useSelection((s) => s.ids.size)
  return (
    <p className="sr-only" role="status" aria-label="Selection">
      {n ? `${n.toLocaleString()} selected` : ''}
    </p>
  )
}

/**
 * Below the list header while anything is selected (never over it): the count and Clear, plus the bulk
 * actions unless the detail pane's Selection summary already shows them (then one slim row).
 */
export function BulkBar({ visible, inView, elsewhere, children }: { visible: Id[]; inView?: Id[]; elsewhere?: string; children?: ReactNode }) {
  const ids = useSelection((s) => s.ids)
  const slim = usePaneActions()
  if (!ids.size) return null
  return (
    <div className={`bulk${slim ? ' bulk-slim' : ''}`} role="toolbar" aria-label="Bulk actions">
      <span className="bulk-n">{selectedText(ids, visible, inView, elsewhere)}</span>
      <Tooltip label="Clear the selection (Esc)">
        <button type="button" className="btn icon bulk-clear" aria-label="Clear selection" onClick={selection.clear}>
          <X size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </Tooltip>
      {!slim && children}
    </div>
  )
}
