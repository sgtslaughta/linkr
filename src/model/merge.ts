import {
  deepEqual, flatten, locate, omit, pruneTrash, slot, trashIds, unflatten,
  type Fields, type Flat, type Node,
} from './merge-flatten'
import { ROOT, type Collection, type Id, type Settings, type TrashEntry } from './types'

export interface Conflict {
  key: string
  id: Id
  kind: 'field' | 'delete-edit'
  field?: string
  mine: unknown
  theirs: unknown
}

const clone = <T>(x: T): T => (x === undefined ? x : structuredClone(x))

/** Three-way merge of a flat field record. Same key changed differently on both sides → conflict, keep mine. */
function mergeFields(id: Id, b: Fields, m: Fields, t: Fields, conflicts: Conflict[]): Fields {
  const out: Fields = {}
  for (const k of new Set([...Object.keys(b), ...Object.keys(m), ...Object.keys(t)])) {
    const [bv, mv, tv] = [b[k], m[k], t[k]]
    let v = mv
    if (deepEqual(mv, bv)) v = tv
    else if (deepEqual(tv, bv) || deepEqual(mv, tv)) v = mv
    else if (k === 'updated' && typeof mv === 'string' && typeof tv === 'string') v = mv > tv ? mv : tv
    else conflicts.push({ key: `${id}:${k}`, id, kind: 'field', field: k, mine: clone(mv), theirs: clone(tv) })
    if (v !== undefined) out[k] = clone(v)
  }
  return out
}

const deleteEdit = (id: Id, m?: Node, t?: Node): Conflict => ({
  key: `${id}:delete-edit`, id, kind: 'delete-edit',
  mine: m ? clone(m.fields) : null, theirs: t ? clone(t.fields) : null,
})

const edited = (a: Node, b: Node) => a.parent !== b.parent || !deepEqual(a.fields, b.fields)

/** Decide which items survive, with merged fields and parent. */
function mergeNodes(
  B: Flat, M: Flat, T: Flat, tomb: { m: Set<Id>; t: Set<Id> }, conflicts: Conflict[], kept: Map<Id, Flat>,
) {
  const nodes = new Map<Id, Node>()
  for (const id of new Set([...B.nodes.keys(), ...M.nodes.keys(), ...T.nodes.keys()])) {
    const [b, m, t] = [B.nodes.get(id), M.nodes.get(id), T.nodes.get(id)]
    if (m && t) {
      const parent = m.parent !== b?.parent ? m.parent : t.parent // both moved → mine
      nodes.set(id, { kind: m.kind, parent, fields: mergeFields(id, b?.fields ?? {}, m.fields, t.fields, conflicts) })
    } else if (m || t) {
      const only = (m ?? t)!
      if (b) {
        if (!edited(b, only)) continue // deleted on one side, untouched on the other
        conflicts.push(deleteEdit(id, m, t))
        kept.set(id, m ? M : T)
      } else if ((m ? tomb.t : tomb.m).has(id)) continue // the other side trashed it
      nodes.set(id, clone(only))
    }
  }
  return nodes
}

/** Re-attach orphans: a deleted parent that still has children is kept and flagged. */
function resurrect(nodes: Map<Id, Node>, M: Flat, T: Flat, conflicts: Conflict[], kept: Map<Id, Flat>) {
  for (const n of nodes.values()) { // Map iteration also visits entries added during the loop
    const p = n.parent
    if (p === ROOT || nodes.has(p)) continue
    const [m, t] = [M.nodes.get(p), T.nodes.get(p)]
    nodes.set(p, clone((m ?? t)!))
    kept.set(p, m ? M : T)
    if (!conflicts.some((c) => c.id === p && c.kind === 'delete-edit')) conflicts.push(deleteEdit(p, m, t))
  }
}

/** A group kept against a delete also keeps the base descendants its surviving side still has. */
function restoreChildren(nodes: Map<Id, Node>, B: Flat, kept: Map<Id, Flat>) {
  for (const [g, S] of kept) { // also visits groups added below
    for (const [id, n] of S.nodes) {
      if (n.parent !== g || nodes.has(id) || !B.nodes.has(id)) continue
      nodes.set(id, clone(n))
      kept.set(id, S)
    }
  }
}

/** Crossing group moves can form a cycle: revert a member to mine's parent (or root). Returns true if changed. */
function breakCycles(nodes: Map<Id, Node>, M: Flat): boolean {
  let changed = false
  for (const start of nodes.keys()) {
    const path: Id[] = []
    let cur = start
    while (cur !== ROOT && nodes.has(cur) && !path.includes(cur)) {
      path.push(cur)
      cur = nodes.get(cur)!.parent
    }
    if (cur === ROOT || !nodes.has(cur)) continue
    const cycle = path.slice(path.indexOf(cur))
    const fix = cycle.find((id) => M.nodes.has(id) && M.nodes.get(id)!.parent !== nodes.get(id)!.parent)
    nodes.get(fix ?? cycle[0])!.parent = fix ? M.nodes.get(fix)!.parent : ROOT
    changed = true
  }
  return changed
}

/** Insert ids of `second` missing from `first` after their predecessor in `second` (past ids `second` lacks). */
function weave(first: Id[], second: Id[]): Id[] {
  const out = [...first]
  const inSecond = new Set(second)
  let prev: Id | undefined
  for (const id of second) {
    if (!out.includes(id)) {
      let i = prev === undefined ? 0 : out.indexOf(prev) + 1
      while (i < out.length && !inSecond.has(out[i])) i++
      out.splice(i, 0, id)
    }
    prev = id
  }
  return out
}

/** Per-slot child order: the only reordering side wins; both reordered → mine, then theirs' extra ids appended. */
function mergeOrder(nodes: Map<Id, Node>, B: Flat, M: Flat, T: Flat): Map<string, Id[]> {
  const members = new Map<string, Id[]>()
  for (const [id, n] of nodes) {
    const s = slot(n.parent, n.kind)
    members.set(s, [...(members.get(s) ?? []), id])
  }
  const order = new Map<string, Id[]>()
  for (const [s, ids] of members) {
    const [bo, mo, to] = [B, M, T].map((f) => f.order.get(s) ?? [])
    const reordered = (side: Id[]) =>
      !deepEqual(side.filter((id) => bo.includes(id)), bo.filter((id) => side.includes(id)))
    const [rm, rt] = [reordered(mo), reordered(to)]
    const seq = rm && rt ? [...mo, ...to] : rt ? weave(to, mo) : weave(mo, to)
    const keep = new Set(ids)
    order.set(s, [...new Set([...seq, ...bo, ...ids])].filter((id) => keep.has(id)))
  }
  return order
}

/** Trash as a three-way set keyed by item id, then pruned to be disjoint from the live tree. */
function mergeTrash(base: Collection, mine: Collection, theirs: Collection, live: Set<Id>): TrashEntry[] {
  const [tb, tm, tt] = [base, mine, theirs].map((c) => new Map(c.trash.map((e) => [e.item.id, e])))
  const out = new Map<Id, TrashEntry>()
  for (const [id, e] of [...tm, ...tt]) {
    if (out.has(id)) continue
    if ((tm.has(id) && tt.has(id)) || !tb.has(id)) out.set(id, clone(e))
  }
  return pruneTrash([...out.values()], live)
}

export function merge3(base: Collection, mine: Collection, theirs: Collection): { merged: Collection; conflicts: Conflict[] } {
  const conflicts: Conflict[] = []
  const [B, M, T] = [base, mine, theirs].map(flatten)
  const baseTomb = trashIds(base)
  const fresh = (c: Collection) => new Set([...trashIds(c)].filter((id) => !baseTomb.has(id)))
  const kept = new Map<Id, Flat>()
  const nodes = mergeNodes(B, M, T, { m: fresh(mine), t: fresh(theirs) }, conflicts, kept)
  do {
    resurrect(nodes, M, T, conflicts, kept)
    restoreChildren(nodes, B, kept)
  } while (breakCycles(nodes, M))

  const [bRest, mRest, tRest] = [base, mine, theirs].map((c) => omit(c, ['settings', 'groups', 'trash']))
  const merged = {
    ...mergeFields('collection', bRest, mRest, tRest, []), // version + unknown keys: mine wins silently
    settings: mergeFields('settings', base.settings, mine.settings, theirs.settings, conflicts) as Settings,
    groups: unflatten(nodes, mergeOrder(nodes, B, M, T)),
    trash: mergeTrash(base, mine, theirs, new Set(nodes.keys())),
  } as Collection
  return { merged, conflicts }
}

/** Apply the user's picks. Choosing the deleting side of a delete-edit moves the item (and its subtree) to trash. */
export function applyChoices(
  merged: Collection, conflicts: Conflict[], choices: Record<string, 'mine' | 'theirs'>,
): Collection {
  const out = structuredClone(merged)
  for (const c of conflicts) {
    const pick = choices[c.key]
    if (!pick) continue
    const value = pick === 'mine' ? c.mine : c.theirs
    const hit = locate(out.groups, c.id)
    if (c.kind === 'delete-edit') {
      if (value !== null || !hit) continue
      const [item] = hit.arr.splice(hit.i, 1)
      const entry = { item, from: hit.parent, deleted: new Date().toISOString() }
      out.trash = pruneTrash([entry, ...out.trash], new Set(flatten(out).nodes.keys())) // replaces same-id entry
      continue
    }
    const target = (c.id === 'settings' ? out.settings : hit?.arr[hit.i]) as Fields | undefined
    if (!target || !c.field) continue
    if (value === undefined) delete target[c.field]
    else target[c.field] = clone(value)
  }
  return out
}
