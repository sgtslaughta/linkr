import { useLibrary } from '../store/library'
import { deleteForever, emptyTrash, restoreItem, trashItem } from '../model/trash'
import { locate } from '../model/merge-flatten'
import { ROOT, type Collection, type Group, type Id, type Link } from '../model/types'
import { toast } from './kit/toast'

export const isGroup = (x: Link | Group): x is Group => Array.isArray(x.links) && Array.isArray(x.groups)
export const nameOf = (x: Link | Group) => (isGroup(x) ? x.name : x.title)
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

/** Every link under a group, archived included. */
export const linkCount = (g: Group): number => g.links.length + g.groups.reduce((n, s) => n + linkCount(s), 0)

/** "Dev / Rust" for a live group id; null when the group is gone. */
export function groupPath(groups: Group[], id: Id): string | null {
  for (const g of groups) {
    if (g.id === id) return g.name
    const sub = groupPath(g.groups, id)
    if (sub) return `${g.name} / ${sub}`
  }
  return null
}

/** Where a trash entry came from: a group path, "Top level", or "Deleted group". */
export const fromLabel = (c: Collection, from: Id) => (from === ROOT ? 'Top level' : (groupPath(c.groups, from) ?? 'Deleted group'))

const linksIn = (x: Link | Group): Link[] => (isGroup(x) ? [...x.links, ...x.groups.flatMap(linksIn)] : [x])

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
    const { collection, selection, select } = useLibrary.getState()
    const hit = locate(collection.groups, id)
    if (!hit) return
    const name = nameOf(hit.arr[hit.i])
    edit((d) => trashItem(d, id))
    if (selection.linkId === id) select({ linkId: null })
    if (selection.groupId === id) select({ groupId: null })
    toast(`Moved “${name}” to Trash`, { label: 'Undo', run: () => useLibrary.getState().undo() })
  },
  restore(id: Id) {
    const entry = useLibrary.getState().collection.trash.find((e) => e.item.id === id)
    if (!entry) return
    let to: Id | null = null
    let dropped: string[] = []
    edit((d) => {
      to = restoreItem(d, id)
      dropped = dropTakenShorts(d, id)
    })
    const name = nameOf(entry.item)
    if (dropped.length) {
      const q = dropped.map((s) => `“${s}”`).join(', ')
      toast(dropped.length === 1 ? `Restored “${name}”. Short name ${q} was already taken, so it was removed.` : `Restored “${name}”. Short names ${q} were already taken, so they were removed.`)
      return
    }
    const dest = to ? (groupPath(useLibrary.getState().collection.groups, to) ?? 'Top level') : 'Top level'
    toast(`Restored “${name}” to ${dest}`)
  },
  deleteForever(id: Id) {
    edit((d) => deleteForever(d, id))
  },
  empty() {
    edit(emptyTrash)
  },
}

/** Stable: the actions read the store when called. */
export const useTrashActions = () => actions
