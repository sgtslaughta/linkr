import type { Group, Id } from '../model/types'

/** One group in tree order. `key` is the folded name; `at[i]` is the name index of key[i] (plus a sentinel). */
export type GroupRow = { g: Group; id: Id; name: string; depth: number; anc: Id[]; key: string; at: number[] }
/** A row on screen: `match` false for an ancestor kept as context; `hit` is the [start, end) to highlight. */
export type ShownRow = GroupRow & { match: boolean; hit?: [number, number] }

const fold1 = (c: string) => c.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
/** Case- and diacritic-insensitive form. */
export const fold = (s: string) => [...s].map(fold1).join('')

/** Flatten the tree once per library change; filtering then only scans strings. */
export function groupIndex(groups: Group[]): GroupRow[] {
  const rows: GroupRow[] = []
  const walk = (gs: Group[], anc: Id[]) => {
    for (const g of gs) {
      let key = ''
      const at: number[] = []
      let i = 0
      for (const c of g.name) {
        const f = fold1(c)
        key += f
        for (let k = 0; k < f.length; k++) at.push(i)
        i += c.length
      }
      at.push(g.name.length)
      rows.push({ g, id: g.id, name: g.name, depth: anc.length, anc, key, at })
      walk(g.groups, [...anc, g.id])
    }
  }
  walk(groups, [])
  return rows
}

/** Matches on the folded name (substring) plus their ancestors, in tree order. Empty query: every row. */
export function filterGroups(index: GroupRow[], query: string): { rows: ShownRow[]; matches: number } {
  const q = fold(query.trim())
  if (!q) return { rows: index.map((r) => ({ ...r, match: true })), matches: index.length }
  const hits = new Map<Id, [number, number]>()
  const keep = new Set<Id>()
  for (const r of index) {
    const i = r.key.indexOf(q)
    if (i < 0) continue
    hits.set(r.id, [r.at[i], r.at[i + q.length] ?? r.name.length])
    keep.add(r.id)
    for (const a of r.anc) keep.add(a)
  }
  const rows = index.filter((r) => keep.has(r.id)).map((r) => ({ ...r, match: hits.has(r.id), hit: hits.get(r.id) }))
  return { rows, matches: hits.size }
}
