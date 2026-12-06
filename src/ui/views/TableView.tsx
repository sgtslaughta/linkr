import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { Id, Link, Settings } from '../../model/types'
import { hostOf } from '../../model/url'
import { useLayout } from '../../theme/useTheme'
import { LENSES, type Bucket, type Lens } from '../../views/lens'
import { openLink } from '../openLink'
import { LinkGlyph } from '../slots/LinkGlyph'
import { ShortName } from '../slots/ShortName'
import { TagDisplay } from '../slots/TagDisplay'
import { optionId, typeLabel } from './LinkTiles'
import { sortRows, type ColKey, type Sort } from './tableSort'
import { windowRange } from './windowRange'

interface Props {
  links: Link[]
  settings: Settings
  selectedId: Id | null
  onSelect(id: Id): void
  /** accessible name of the grid */
  label?: string
  /** a bucket lens adds its key as the first column and sorts by it first (no bucket header rows) */
  lens?: Lens
  buckets?: Bucket[] | null
  /** the rows in table order, for j/k and arrows (Shell walks them) */
  onOrder?: (rows: Link[]) => void
}

type Col = { key: ColKey | 'lens'; label: string }
const COLS: Col[] = [
  { key: 'short', label: 'Short' },
  { key: 'title', label: 'Title' },
  { key: 'domain', label: 'Domain' },
  { key: 'type', label: 'Type' },
  { key: 'tags', label: 'Tags' },
  { key: 'added', label: 'Added' },
  { key: 'updated', label: 'Updated' },
]
/** Windowing starts above this many rows; below it every row renders. */
const WINDOW_ABOVE = 200
const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const

/** asc → desc → none on the same column; a new column starts at asc. */
const nextSort = (s: Sort | null, key: ColKey): Sort | null =>
  s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : null

/** scrollTop that shows row `i` under a sticky header of `headH` in a viewport of `vh`. */
function reveal(top: number, i: number, rowH: number, headH: number, vh: number) {
  if (i * rowH < top) return i * rowH
  const bottom = headH + (i + 1) * rowH
  return bottom > top + vh ? bottom - vh : top
}

function Cell({ col, l, settings, lensLabel }: { col: Col['key']; l: Link; settings: Settings; lensLabel?: string }) {
  switch (col) {
    case 'lens': return <td className="dt-lens">{lensLabel}</td>
    case 'short': return <td className="dt-short"><ShortName link={l} /></td>
    case 'title': return <td className="dt-name"><span className="dt-t"><LinkGlyph link={l} size={18} /><span className="dt-title">{l.title}</span></span></td>
    case 'domain': return <td className="dt-domain">{hostOf(l.url)}</td>
    case 'type': return <td className="dt-type">{typeLabel(l, settings)}</td>
    case 'tags': return <td className="dt-tags"><span className="tags">{l.tags?.slice(0, 2).map((t) => <TagDisplay key={t} tag={t} settings={settings} />)}</span></td>
    default: return <td className={`dt-date dt-${col}`}><time dateTime={l[col].slice(0, 10)}>{l[col].slice(0, 10)}</time></td>
  }
}

/** View D: a dense, sortable table with row selection (grid, aria-activedescendant) and windowing. */
export function TableView({ links, settings, selectedId, onSelect, label = 'Links', lens = 'tree', buckets, onOrder }: Props) {
  const rowH = useLayout().density === 'compact' ? 28 : 32
  const [sort, setSort] = useState<Sort | null>(null)
  const lensOn = (lens === 'domain' || lens === 'tag' || lens === 'type') && !!buckets
  // each link once, in its first bucket (a link with two tags sorts by its first tag in bucket order)
  const bucketOf = useMemo(() => {
    const m = new Map<Id, number>()
    if (lensOn) buckets!.forEach((b, i) => b.links.forEach((l) => m.has(l.id) || m.set(l.id, i)))
    return m
  }, [lensOn, buckets])
  const rows = useMemo(
    () => sortRows(links, sort, settings, lensOn ? (l) => bucketOf.get(l.id) ?? 0 : undefined),
    [links, sort, settings, lensOn, bucketOf],
  )
  useEffect(() => onOrder?.(rows), [rows, onOrder])
  const cols: Col[] = lensOn
    ? [{ key: 'lens', label: LENSES.find((x) => x.id === lens)!.label }, ...COLS.filter((c) => c.key !== lens)]
    : COLS

  const wrap = useRef<HTMLDivElement>(null)
  const [vp, setVp] = useState({ top: 0, vh: 0, headH: rowH })
  // Bring the selected row into view while rendering, so the activedescendant target always exists.
  const at = selectedId ? rows.findIndex((l) => l.id === selectedId) : -1
  const [shown, setShown] = useState<{ at: number; rows: Link[] } | null>(null)
  const [jump, setJump] = useState<{ top: number } | null>(null)
  if (shown?.at !== at || shown.rows !== rows) {
    setShown({ at, rows })
    const top = at < 0 ? vp.top : reveal(vp.top, at, rowH, vp.headH, vp.vh)
    if (top !== vp.top) {
      setVp((v) => ({ ...v, top }))
      setJump({ top })
    }
  }
  useLayoutEffect(() => {
    if (jump && wrap.current) wrap.current.scrollTop = jump.top
  }, [jump])
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const measure = () => setVp((v) => ({ ...v, vh: el.clientHeight, headH: el.querySelector('thead')?.offsetHeight || v.headH }))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const windowed = rows.length > WINDOW_ABOVE
  const w = windowed ? windowRange(rows.length, rowH, vp.top, Math.max(0, vp.vh - vp.headH)) : { start: 0, end: rows.length, padTop: 0, padBottom: 0 }
  const pad = (h: number) => h > 0 && <tr className="dt-pad" aria-hidden style={{ height: h }}><td colSpan={cols.length} /></tr>
  const active = at >= 0 ? optionId(rows[at].id) : undefined

  return (
    <div className="dt-wrap" ref={wrap} onScroll={(e) => setVp((v) => ({ ...v, top: e.currentTarget.scrollTop }))}>
      <table
        className={`dt${lensOn ? ' dt-lensed' : ''}`}
        role="grid"
        aria-label={label}
        aria-rowcount={rows.length + 1}
        aria-multiselectable="false"
        tabIndex={0}
        aria-activedescendant={active}
        style={{ '--dt-h': `${rowH}px` } as CSSProperties}
      >
        <thead>
          <tr role="row" aria-rowindex={1}>
            {cols.map((c) => {
              const dir = sort?.key === c.key ? sort.dir : null
              if (c.key === 'lens') return <th key={c.key} scope="col" className="dt-c-lens">{c.label}</th>
              const key = c.key
              const Arrow = dir === 'desc' ? ArrowDown : ArrowUp
              return (
                <th key={key} scope="col" className={`dt-c-${key}`} aria-sort={dir ? ARIA_SORT[dir] : 'none'}>
                  <button type="button" className="dt-sort" title={`Sort by ${c.label}`} onClick={() => setSort((s) => nextSort(s, key))}>
                    {c.label}
                    <Arrow size={12} strokeWidth={2} aria-hidden className={dir ? 'on' : undefined} />
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {pad(w.padTop)}
          {rows.slice(w.start, w.end).map((l, j) => {
            const i = w.start + j
            const lensLabel = lensOn ? buckets![bucketOf.get(l.id) ?? 0]?.label : undefined
            return (
              <tr
                key={l.id}
                id={optionId(l.id)}
                role="row"
                aria-rowindex={i + 2}
                aria-selected={l.id === selectedId}
                className="dt-row"
                onClick={() => onSelect(l.id)}
                onDoubleClick={() => openLink(l.url)}
              >
                {cols.map((c) => <Cell key={c.key} col={c.key} l={l} settings={settings} lensLabel={lensLabel} />)}
              </tr>
            )
          })}
          {pad(w.padBottom)}
        </tbody>
      </table>
    </div>
  )
}
