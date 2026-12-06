/** The table view's columns, sort, widths and filters: `settings.table`, global (every group shares it). */

export const TABLE_COLS = ['short', 'title', 'domain', 'type', 'tags', 'added', 'updated'] as const
export type ColKey = (typeof TABLE_COLS)[number]

/** Columns with a stored width. The title has none: it takes whatever room is left. */
export const SIZED_COLS = ['short', 'domain', 'type', 'tags', 'added', 'updated'] as const satisfies readonly ColKey[]
export type SizedCol = (typeof SIZED_COLS)[number]

export const MIN_W: Record<SizedCol, number> = { short: 48, domain: 64, type: 56, tags: 64, added: 80, updated: 80 }
export const MAX_W = 640

/** Date filters: within the last N days. */
export const WITHIN_DAYS = ['7', '30', '365'] as const

export interface TableSort {
  key: ColKey
  dir: 'asc' | 'desc'
}
export interface TableSettings {
  widths?: Partial<Record<SizedCol, number>>
  sort?: TableSort
  filters?: Partial<Record<ColKey, string>>
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const has = <T extends string>(list: readonly T[], k: unknown): k is T => list.includes(k as T)
export const clampW = (col: SizedCol, w: number) => Math.round(Math.min(MAX_W, Math.max(MIN_W[col], w)))

/** Drops empty parts; undefined when nothing is left (so nothing is written). */
export function compactTable(t: TableSettings): TableSettings | undefined {
  const out: TableSettings = {}
  if (t.widths && Object.keys(t.widths).length) out.widths = t.widths
  if (t.sort) out.sort = t.sort
  const f = Object.entries(t.filters ?? {}).filter(([, v]) => v)
  if (f.length) out.filters = Object.fromEntries(f)
  return Object.keys(out).length ? out : undefined
}

/** Validates `settings.table` from a file: unknown columns dropped, widths clamped, each fix reported. */
export function normTable(raw: unknown, report: (path: string, message: string) => void): TableSettings | undefined {
  const P = 'settings.table'
  if (raw === undefined) return undefined
  if (!isObj(raw)) {
    report(P, 'Invalid table settings removed')
    return undefined
  }
  const t: TableSettings = {}
  if (raw.widths !== undefined) {
    if (!isObj(raw.widths)) report(`${P}.widths`, 'Invalid column widths removed')
    else {
      const widths: TableSettings['widths'] = {}
      for (const [k, v] of Object.entries(raw.widths)) {
        if (!has(SIZED_COLS, k) || typeof v !== 'number' || !Number.isFinite(v)) {
          report(`${P}.widths.${k}`, 'Unknown column or invalid width removed')
          continue
        }
        widths[k] = clampW(k, v)
        if (widths[k] !== v) report(`${P}.widths.${k}`, `Width ${v} changed to ${widths[k]} (${MIN_W[k]}–${MAX_W})`)
      }
      t.widths = widths
    }
  }
  if (raw.sort !== undefined) {
    const s = raw.sort
    if (isObj(s) && has(TABLE_COLS, s.key) && (s.dir === 'asc' || s.dir === 'desc')) t.sort = { key: s.key, dir: s.dir }
    else report(`${P}.sort`, 'Invalid sort removed')
  }
  if (raw.filters !== undefined) {
    if (!isObj(raw.filters)) report(`${P}.filters`, 'Invalid filters removed')
    else {
      const filters: TableSettings['filters'] = {}
      for (const [k, v] of Object.entries(raw.filters)) {
        const date = k === 'added' || k === 'updated'
        const ok = has(TABLE_COLS, k) && typeof v === 'string' && (!date || has(WITHIN_DAYS, v))
        if (ok) filters[k] = v
        else report(`${P}.filters.${k}`, 'Unknown column or invalid filter removed')
      }
      t.filters = filters
    }
  }
  return compactTable(t)
}
