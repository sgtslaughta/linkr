import { locate } from './merge-flatten'
import { addGroup, findGroup } from './tree'
import { ROOT, type Collection, type Group, type Id, type Link } from './types'

export const TRASH_DAYS = 30
const RESTORED = 'Restored'

export const isGroup = (x: Link | Group): x is Group => Array.isArray(x.links) && Array.isArray(x.groups)
const parentOrNull = (p: Id) => (p === ROOT ? null : p)

/** Move a link or group (with its subtree) from the live tree to the front of the trash. */
export function trashItem(c: Collection, id: Id, now = new Date()): void {
  const hit = locate(c.groups, id)
  if (!hit) throw new Error(`Item not found: ${id}`)
  const [item] = hit.arr.splice(hit.i, 1)
  c.trash.unshift({ item, from: hit.parent, deleted: now.toISOString() })
}

/** Put a trashed item back. Returns the parent group id it went to (null = top level). */
export function restoreItem(c: Collection, id: Id): Id | null {
  const i = c.trash.findIndex((e) => e.item.id === id)
  if (i < 0) return null
  const [{ item, from }] = c.trash.splice(i, 1)
  const live = locate(c.groups, id)
  if (live) return parentOrNull(live.parent)
  const parent = from === ROOT ? undefined : findGroup(c, from)
  if (isGroup(item)) {
    ;(parent ? parent.groups : c.groups).push(item)
    return parent?.id ?? null
  }
  const dest = parent ?? c.groups.find((g) => g.name === RESTORED) ?? findGroup(c, addGroup(c, null, RESTORED))!
  dest.links.push(item)
  return dest.id
}

export function deleteForever(c: Collection, id: Id): void {
  c.trash = c.trash.filter((e) => e.item.id !== id)
}

export function emptyTrash(c: Collection): void {
  c.trash = []
}

/** Pure: drop entries older than TRASH_DAYS. Unparsable dates are kept. Returns `c` when nothing expired. */
export function purgeExpired(c: Collection, now: Date): Collection {
  const cutoff = now.getTime() - TRASH_DAYS * 86_400_000
  const trash = c.trash.filter((e) => !(Date.parse(e.deleted) < cutoff))
  return trash.length === c.trash.length ? c : { ...c, trash }
}
