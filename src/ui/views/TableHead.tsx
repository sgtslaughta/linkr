import { useRef, type CSSProperties, type ReactNode, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { ArrowDown, ArrowUp, Filter, X } from 'lucide-react'
import { clampW, MAX_W, MIN_W, SIZED_COLS, type ColKey, type SizedCol, type TableSettings } from '../../model/tableSettings'
import { activeFilters } from './tableFilter'
import { commitTable, setTable, toggleFilterRow, useTable, useTableUi } from './tableState'
import { Tooltip } from '../tooltip/Tooltip'

export type Col = { key: ColKey | 'lens'; label: string }

/** Widths before any resize (the CSS uses the same values as fallbacks). */
export const DEFAULT_W: Record<SizedCol, number> = { short: 96, domain: 140, type: 88, tags: 124, added: 96, updated: 96 }
/** A resize never squeezes the title below this. */
const TITLE_MIN = 160
const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const
const sized = (k: Col['key']): k is SizedCol => (SIZED_COLS as readonly string[]).includes(k)

const withW = (col: SizedCol, w: number) => (t: TableSettings): TableSettings => ({ ...t, widths: { ...t.widths, [col]: w } })
const withF = (col: ColKey, v: string) => (t: TableSettings): TableSettings => ({ ...t, filters: { ...t.filters, [col]: v } })
export const clearFilters = () => setTable((t) => ({ ...t, filters: undefined }))

/** Clamp to the column's range, and grow only as far as the title keeps TITLE_MIN (when laid out). */
function limit(col: SizedCol, th: HTMLElement | null, want: number) {
  const titleW = th?.parentElement?.querySelector<HTMLElement>('.dt-c-title')?.offsetWidth
  const cur = th?.offsetWidth || want
  const max = titleW ? cur + Math.max(0, titleW - TITLE_MIN) : MAX_W
  return clampW(col, Math.min(want, Math.max(max, MIN_W[col])))
}

/** Widest rendered content of the column (header label and the windowed rows), plus cell padding. */
function fitWidth(th: HTMLElement, col: SizedCol) {
  const r = document.createRange()
  const width = (el: Element) => (r.selectNodeContents(el), r.getBoundingClientRect().width)
  const label = th.querySelector('.dt-l')
  let w = label ? width(label) + 32 : 0 // padding, gap and the sort arrow
  th.closest('table')?.querySelectorAll(`tbody td.dt-${col}`).forEach((td) => (w = Math.max(w, width(td) + 18)))
  return Math.ceil(w)
}

function Resizer({ col, label, width }: { col: SizedCol; label: string; width: number }) {
  const drag = useRef<{ x: number; w: number; id: number } | null>(null)
  const th = (el: Element) => el.closest('th')
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { x: e.clientX, w: th(e.currentTarget)?.offsetWidth || width, id: e.pointerId }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d?.id === e.pointerId) setTable(withW(col, limit(col, th(e.currentTarget), d.w + e.clientX - d.x)), 'drag')
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return
    drag.current = null
    commitTable()
  }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!by) return
    e.preventDefault()
    e.stopPropagation()
    setTable(withW(col, limit(col, th(e.currentTarget), width + by * (e.shiftKey ? 32 : 8))), 'idle')
  }
  const fit = (e: MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
    const h = th(e.currentTarget)
    if (h) setTable(withW(col, limit(col, h, fitWidth(h, col))))
  }
  return (
    <div
      className="dt-rs"
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label} column`}
      aria-valuenow={width}
      aria-valuemin={MIN_W[col]}
      aria-valuemax={MAX_W}
      title="Drag to resize, double-click to fit"
      tabIndex={0}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={fit}
      onKeyDown={key}
    />
  )
}

/** asc → desc → none on the same column; a new column starts at asc. */
const nextSort = (s: TableSettings['sort'], key: ColKey): TableSettings['sort'] =>
  s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : undefined

const DATE_OPTS: [string, string][] = [['', 'Any time'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['365', 'Last year']]

function FilterCell({ col, label, value, options }: { col: ColKey; label: string; value: string; options?: string[] }) {
  const name = `Filter ${label}`
  const date = col === 'added' || col === 'updated'
  if (date || options) {
    const opts: [string, string][] = date ? DATE_OPTS : [['', 'All'], ...options!.map((o): [string, string] => [o, o])]
    if (value && !opts.some(([v]) => v === value)) opts.push([value, value])
    return (
      <select className="dt-fi" aria-label={name} value={value} onChange={(e) => setTable(withF(col, e.target.value))}>
        {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    )
  }
  return <input className="dt-fi" type="search" aria-label={name} placeholder="Filter" value={value} onChange={(e) => setTable(withF(col, e.target.value), 'idle')} />
}

interface HeadProps {
  cols: Col[]
  state: TableSettings
  /** dropdown values for type and tags */
  options: { type: string[]; tags: string[] }
  /** the column a lens replaced, filtered from the lens column */
  lensCol?: { key: ColKey; label: string }
  /** the leading select-all checkbox */
  select?: ReactNode
}

/** Header row (sort buttons, resize handles) and the optional filter row. */
export function TableHead({ cols, state, options, lensCol, select }: HeadProps) {
  const open = useTableUi((s) => s.open)
  const sort = state.sort
  return (
    <thead>
      <tr role="row" aria-rowindex={1}>
        {select && <th scope="col" className="dt-c-sel">{select}</th>}
        {cols.map((c) => {
          if (c.key === 'lens') return <th key={c.key} scope="col" className="dt-c-lens">{c.label}</th>
          const key = c.key
          const dir = sort?.key === key ? sort.dir : null
          const Arrow = dir === 'desc' ? ArrowDown : ArrowUp
          const w = sized(key) ? state.widths?.[key] : undefined
          return (
            <th key={key} scope="col" className={`dt-c-${key}`} aria-sort={dir ? ARIA_SORT[dir] : 'none'} style={w ? ({ '--w': `${w}px` } as CSSProperties) : undefined}>
              <Tooltip label={`Sort by ${c.label}`}>
                <button type="button" className="dt-sort" onClick={() => setTable((t) => ({ ...t, sort: nextSort(t.sort, key) }))}>
                  <span className="dt-l">{c.label}</span>
                  <Arrow size={12} strokeWidth={2} aria-hidden className={dir ? 'on' : undefined} />
                </button>
              </Tooltip>
              {sized(key) && <Resizer col={key} label={c.label} width={w ?? DEFAULT_W[key]} />}
            </th>
          )
        })}
      </tr>
      {open && (
        <tr role="row" aria-rowindex={2} className="dt-filters">
          {select && <td className="dt-c-sel" />}
          {cols.map((c) => {
            // the lens column stands in for the column it replaced (domain, type): its filter lives here
            const f = c.key === 'lens' ? lensCol : { key: c.key, label: c.label }
            return (
              <td key={c.key} className={`dt-c-${c.key}`}>
                {f && <FilterCell col={f.key} label={f.label} value={state.filters?.[f.key] ?? ''} options={f.key === 'type' || f.key === 'tags' ? options[f.key] : undefined} />}
              </td>
            )
          })}
        </tr>
      )}
    </thead>
  )
}

/** The funnel for the header's tools: shows the filter row, with the count of active filters, and a clear. */
export function FilterToggle() {
  const open = useTableUi((s) => s.open)
  const n = activeFilters(useTable().filters)
  return (
    <span className="dt-ft">
      <Tooltip label="Filter the table by column">
        <button type="button" className={`btn dt-funnel${n ? ' on' : ''}`} aria-pressed={open} aria-label={n ? `Filters (${n} active)` : 'Filters'} onClick={toggleFilterRow}>
          <Filter size={16} strokeWidth={1.5} aria-hidden />
          <span className="dt-fl" aria-hidden>Filter</span>
          {n > 0 && <span className="dt-fn" aria-hidden>{n}</span>}
        </button>
      </Tooltip>
      {n > 0 && (
        <Tooltip label="Clear filters">
          <button type="button" className="btn icon" aria-label="Clear filters" onClick={clearFilters}>
            <X size={16} strokeWidth={1.5} aria-hidden />
          </button>
        </Tooltip>
      )}
    </span>
  )
}
