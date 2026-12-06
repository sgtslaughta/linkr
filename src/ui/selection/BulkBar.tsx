import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import type { Id } from '../../model/types'
import { selection, useSelection } from './store'

/** "3 selected · 1 hidden by filters": selected links the list doesn't show (search, column filters) are counted apart. */
export function selectedText(ids: ReadonlySet<Id>, visible: Id[]) {
  const seen = visible.reduce((n, id) => n + (ids.has(id) ? 1 : 0), 0)
  const hidden = ids.size - seen
  return `${ids.size.toLocaleString()} selected${hidden ? ` · ${hidden.toLocaleString()} hidden by filters` : ''}`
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

/** Over the list header while anything is selected: the count, Clear, and the bulk actions. */
export function BulkBar({ visible, children }: { visible: Id[]; children?: ReactNode }) {
  const ids = useSelection((s) => s.ids)
  if (!ids.size) return null
  return (
    <div className="bulk" role="toolbar" aria-label="Bulk actions">
      <span className="bulk-n">{selectedText(ids, visible)}</span>
      <button type="button" className="btn icon bulk-clear" aria-label="Clear selection" title="Clear the selection (Esc)" onClick={selection.clear}>
        <X size={16} strokeWidth={1.5} aria-hidden />
      </button>
      {children}
    </div>
  )
}
