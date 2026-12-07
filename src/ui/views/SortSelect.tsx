import type { Group } from '../../model/types'
import { findGroup } from '../../model/tree'
import { SORT_KEYS, SORT_LABELS } from '../../model/sort'
import type { SortKey } from '../../model/types'
import { useLibrary } from '../../store/library'
import { readOnlyWhy } from '../useExternalDrop'
import { Tooltip } from '../tooltip/Tooltip'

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
      <label className="lens">
        <span className="lens-l">Sort</span>
        <Tooltip label={ro ? readOnlyWhy() : 'How this group orders its links; Manual keeps drag order'}>
          <select value={sort} aria-disabled={ro || undefined} aria-describedby={ro ? 'sort-why' : sort !== 'manual' ? 'sort-hint' : undefined} onChange={(e) => !ro && set(e.target.value as SortKey)}>
            {SORT_KEYS.map((k) => (
              <option key={k} value={k}>{SORT_LABELS[k]}</option>
            ))}
          </select>
        </Tooltip>
      </label>
      {ro && <span id="sort-why" className="sr-only">{readOnlyWhy()}</span>}
      {sort !== 'manual' && !ro && <span id="sort-hint" className="sort-hint">Sorted by {SORT_LABELS[sort]}: switch to Manual to drag</span>}
    </>
  )
}
