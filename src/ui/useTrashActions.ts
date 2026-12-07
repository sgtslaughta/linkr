import { useLibrary } from '../store/library'
import { deleteForever, emptyTrash, restoreItem, trashItem } from '../model/trash'
import { locate } from '../model/merge-flatten'
import type { Collection, Id } from '../model/types'
import { toast } from './kit/toast'
import { linksIn, nameOf, parentName } from './trashFormat'
import { plural } from '../text/plural'

/** After restoring `id`: a restored link whose short is now used by another live link loses it. Returns the dropped shorts. */
function dropTakenShorts(d: Collection, id: Id): string[] {
  const hit = locate(d.groups, id)
  if (!hit) return []
  const back = linksIn(hit.arr[hit.i])
  const mine = new Set(back.map((l) => l.id))
  const taken = new Set(d.groups.flatMap(linksIn).filter((l) => !mine.has(l.id) && l.short).map((l) => l.short))
  const dropped: string[] = []
  for (const l of back) {
    if (l.short && taken.has(l.short)) {
      dropped.push(l.short)
      delete l.short
    }
  }
  return dropped
}

const edit = (recipe: (d: Collection) => void) => useLibrary.getState().edit(recipe)

/** Recoverable deletes: every edit is one undo step and says what happened in a toast. */
const actions = {
  trash(id: Id) {
    const { collection, selection, select, readOnly } = useLibrary.getState()
    if (readOnly) return
    const hit = locate(collection.groups, id)
    if (!hit) return
    const name = nameOf(hit.arr[hit.i])
    edit((d) => trashItem(d, id))
    if (selection.linkId === id) select({ linkId: null })
    if (selection.groupId === id) select({ groupId: null })
    toast(`Moved “${name}” to Trash`, { label: 'Undo', run: () => useLibrary.getState().undo() })
  },
  restore(id: Id) {
    const { collection, readOnly } = useLibrary.getState()
    const entry = collection.trash.find((e) => e.item.id === id)
    if (readOnly || !entry) return
    let to: Id | null = null
    let dropped: string[] = []
    edit((d) => {
      to = restoreItem(d, id)
      dropped = dropTakenShorts(d, id)
    })
    const q = dropped.map((s) => `“${s}”`).join(', ')
    const note = !dropped.length ? '' : dropped.length === 1 ? ` Short name ${q} was already taken, so it was removed.` : ` Short names ${q} were already taken, so they were removed.`
    const msg = `Restored “${nameOf(entry.item)}” to ${parentName(useLibrary.getState().collection, to)}`
    toast(note ? `${msg}.${note}` : msg)
  },
  deleteForever(id: Id) {
    const { collection, readOnly } = useLibrary.getState()
    const entry = collection.trash.find((e) => e.item.id === id)
    if (readOnly || !entry) return
    edit((d) => deleteForever(d, id))
    toast(`Deleted “${nameOf(entry.item)}” forever`)
  },
  empty() {
    const { collection, readOnly } = useLibrary.getState()
    const n = collection.trash.length
    if (readOnly || !n) return
    edit(emptyTrash)
    toast.success(`Emptied Trash: ${plural(n, 'item')}`)
  },
}

/** Stable: the actions read the store when called. */
export const useTrashActions = () => actions
