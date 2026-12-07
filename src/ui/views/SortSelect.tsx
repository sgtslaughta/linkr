import type { Group } from '../../model/types'
import { findGroup } from '../../model/tree'
import { SORT_KEYS, SORT_LABELS } from '../../model/sort'
import type { SortKey } from '../../model/types'
import { useLibrary } from '../../store/library'
import { readOnlyWhy } from '../useExternalDrop'

/** A group's link order: manual (drag) or title, added, updated, domain. One undo step; off when read-only. */
export function SortSelect({ group }: { group: Group }) {
  const ro = useLibrary((s) => s.readOnly)
  const sort = group.sort ?? 'manual'
  const set = (k: SortKey) =>
    useLibrary.getState().edit((d) => {
      const g = findGroup(d, group.id)
      if (g) g.sort = k === 'manual' ? undefined : k
    })
  return (
    <>
      <label className="lens" title={ro ? readOnlyWhy() : 'How this group orders its links. Manual keeps your drag order.'}>
        <span className="lens-l">Sort</span>
        <select value={sort} disabled={ro} aria-describedby={ro ? 'sort-why' : sort !== 'manual' ? 'sort-hint' : undefined} onChange={(e) => set(e.target.value as SortKey)}>
          {SORT_KEYS.map((k) => (
            <option key={k} value={k}>{SORT_LABELS[k]}</option>
          ))}
        </select>
      </label>
      {ro && <span id="sort-why" className="sr-only">{readOnlyWhy()}</span>}
      {sort !== 'manual' && !ro && <span id="sort-hint" className="sort-hint">Sorted by {SORT_LABELS[sort]}: switch to Manual to drag</span>}
    </>
  )
}
