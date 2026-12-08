export interface TagRow {
  tag: string
  n: number
  /** the path below its nearest listed ancestor (the whole path at the top level) */
  label: string
  depth: number
}

const cmp = (a: string, b: string) => {
  const x = a.split('/')
  const y = b.split('/')
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const c = x[i].localeCompare(y[i], undefined, { sensitivity: 'base' })
    if (c) return c
  }
  return x.length - y.length || a.localeCompare(b)
}

/** Nav tag rows: filtered on the whole path (case-insensitive), sorted by segment, nested under listed ancestors. */
export function tagRows(counts: [string, number][], filter: string): TagRow[] {
  const q = filter.trim().toLowerCase()
  const kept = counts.filter(([t]) => t.toLowerCase().includes(q)).sort((a, b) => cmp(a[0], b[0]))
  const listed = new Set(kept.map(([t]) => t))
  return kept.map(([tag, n]) => {
    const parts = tag.split('/')
    let depth = 0
    let at = 0
    for (let i = 1; i < parts.length; i++)
      if (listed.has(parts.slice(0, i).join('/'))) {
        depth++
        at = i
      }
    return { tag, n, label: parts.slice(at).join('/'), depth }
  })
}
