import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ExternalLink, GripVertical } from 'lucide-react'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Id, Link, Settings } from '../../model/types'
import { hostOf } from '../../model/url'
import { useLayout, useRowDelta, useTokenPx } from '../../theme/useTheme'
import { LENSES, type Bucket, type Lens } from '../../views/lens'
import { LinkGlyph } from '../slots/LinkGlyph'
import { ShortName } from '../slots/ShortName'
import { TagDisplay } from '../slots/TagDisplay'
import { optionId, typeLabel } from './LinkTiles'
import { launch, useRowPointer, type RowMenuAt } from './rowPointer'
import { TitleLink } from './TitleLink'

type TitleHandlers = ReturnType<typeof useRowPointer>['title']
import { sortRows, type ColKey } from './tableSort'
import { windowRange } from './windowRange'
import { tableRowH } from './density'
import { EmptyState } from '../kit/EmptyState'
import { clearFilters, TableHead, type Col } from './TableHead'
import { activeFilters, filterRows, tagOptions, typeOptions } from './tableFilter'
import { useLibrary } from '../../store/library'
import { readOnlyWhy } from '../useExternalDrop'
import { readOnlyGrip } from './grip'
import { commitTable, useTable, useTableUi } from './tableState'
import { HeaderCheck, SelectBox, useSelected } from '../selection/SelectBox'
import { Tooltip } from '../tooltip/Tooltip'
import { plural } from '../../text/plural'
import { showDetails } from '../sheetState'

interface Props {
  links: Link[]
  settings: Settings
  selectedId: Id | null
  onSelect(id: Id): void
  /** right click / long press: the row menu */
  onMenu?: RowMenuAt
  /** accessible name of the grid */
  label?: string
  /** a bucket lens adds its key as the first column and sorts by it first (no bucket header rows) */
  lens?: Lens
  buckets?: Bucket[] | null
  /** the rows in table order, for j/k and arrows (Shell walks them) */
  onOrder?: (rows: Link[] | null) => void
  /** the list is one group in manual order: rows may be reordered (when also unsorted and unfiltered) */
  canDrag?: boolean
}

const COLS: Col[] = [
  { key: 'short', label: 'Shortname' },
  { key: 'title', label: 'Title' },
  { key: 'domain', label: 'Domain' },
  { key: 'type', label: 'Type' },
  { key: 'tags', label: 'Tags' },
  { key: 'added', label: 'Added' },
  { key: 'updated', label: 'Updated' },
]
/** Windowing starts above this many rows; below it every row renders. */
const WINDOW_ABOVE = 200

/** scrollTop that shows row `i` under a sticky header of `headH` in a viewport of `vh`. */
function reveal(top: number, i: number, rowH: number, headH: number, vh: number) {
  if (i * rowH < top) return i * rowH
  const bottom = headH + (i + 1) * rowH
  return bottom > top + vh ? bottom - vh : top
}

/** Launch: shown on hover and on the selected row, always on touch (CSS). Never a Tab stop; Enter opens too. */
const OpenBtn = ({ l }: { l: Link }) => (
  <Tooltip label={`Open ${l.title} in a new tab`}>
    <button type="button" className="btn icon dt-open" tabIndex={-1} aria-label={`Open ${l.title}`} {...launch(l.url)}>
      <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
    </button>
  </Tooltip>
)

/**
 * The tags past the first, as "+N": named in full (the hidden ones in its name, all of them in its tooltip), a tab
 * stop on the selected row like the row's other controls; activating it selects the row and shows its details.
 */
function MoreTags({ tags, selected, pick }: { tags: string[]; selected: boolean; pick(): void }) {
  const rest = tags.slice(1)
  return (
    <Tooltip label={tags.join(', ')}>
      <button
        type="button"
        className="dt-more"
        tabIndex={selected ? 0 : -1}
        aria-label={`${plural(rest.length, 'more tag')}: ${rest.join(', ')}`}
        onClick={(e) => (e.stopPropagation(), pick(), showDetails())}
      >
        +{rest.length}
      </button>
    </Tooltip>
  )
}

type CellProps = { col: Col['key']; l: Link; settings: Settings; lensLabel?: string; title: TitleHandlers; desc: boolean; selected: boolean; pick(): void }

function Cell({ col, l, settings, lensLabel, title, desc, selected, pick }: CellProps) {
  switch (col) {
    case 'lens': return <td className="dt-lens">{lensLabel}</td>
    case 'short': return <td className="dt-short"><ShortName link={l} /></td>
    case 'title': return (
      <td className="dt-name">
        <span className="dt-t"><LinkGlyph link={l} size={18} /><TitleLink link={l} className="dt-title" handlers={title} /><OpenBtn l={l} /></span>
        {desc && l.desc && <span className="dt-desc">{l.desc}</span>}
      </td>
    )
    case 'domain': return <td className="dt-domain">{hostOf(l.url)}</td>
    case 'type': return <td className="dt-type">{typeLabel(l, settings)}</td>
    case 'tags': {
      // one chip, the rest folded into +N (the column is ~1 chip wide; the full list is the tooltip and the detail)
      const t = l.tags ?? []
      return (
        <td className="dt-tags">
          <span className="tags">
            {t.slice(0, 1).map((x) => <TagDisplay key={x} tag={x} settings={settings} />)}
            {t.length > 1 && <MoreTags tags={t} selected={selected} pick={pick} />}
          </span>
        </td>
      )
    }
    default: return <td className={`dt-date dt-${col}`}><time dateTime={l[col].slice(0, 10)}>{l[col].slice(0, 10)}</time></td>
  }
}

type RowProps = { l: Link; index: number; hdr: number; selected: boolean; cols: Col[]; settings: Settings; lensLabel?: string; desc: boolean; onSelect(id: Id): void; onMenu?: RowMenuAt; reorder: boolean; why: string }

/** `selected`: the cursor (the detail pane's link); with a multi-selection, aria-selected follows that instead. */
const Row = memo(function Row({ l, index, hdr, selected, cols, settings, lensLabel, desc, onSelect, onMenu, reorder, why }: RowProps) {
  const pick = () => onSelect(l.id)
  const rp = useRowPointer(l, pick, onMenu)
  const sel = useSelected(l.id)
  const ro = useLibrary((s) => s.readOnly)
  // Always draggable onto a group; other rows are drop targets only while reordering makes sense.
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: l.id, disabled: { draggable: ro, droppable: !reorder } })
  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      id={optionId(l.id)}
      role="row"
      aria-rowindex={index + hdr + 1}
      aria-selected={sel.any ? sel.on : selected}
      data-cur={sel.any && selected ? '' : undefined}
      className={`dt-row${isDragging ? ' dragging' : ''}`}
      {...listeners}
      {...rp.row}
      // both: dnd-kit's MouseSensor activates on mousedown; the row's guards Shift+click text selection
      onMouseDown={(e) => (listeners?.onMouseDown?.(e), rp.row.onMouseDown(e))}
    >
      <td className="dt-c-sel">
        <span className="dt-sel-in">
          <SelectBox l={l} on={sel.on} onCursor={pick} />
          <Tooltip label={ro ? readOnlyWhy() : why}>
            <button
              ref={setActivatorNodeRef}
              type="button"
              {...attributes}
              {...(ro ? readOnlyGrip : {})}
              tabIndex={selected ? 0 : -1}
              className="btn icon grip"
              aria-label={`Drag ${l.title}`}
              onClick={(e) => (e.stopPropagation(), pick())}
            >
              <GripVertical size={16} strokeWidth={1.5} aria-hidden />
            </button>
          </Tooltip>
        </span>
      </td>
      {cols.map((c) => <Cell key={c.key} col={c.key} l={l} settings={settings} lensLabel={lensLabel} title={rp.title} desc={desc} selected={selected} pick={pick} />)}
    </tr>
  )
})

/** View D: a dense, sortable table with row selection (grid, aria-activedescendant) and windowing. */
export function TableView({ links, settings, selectedId, onSelect, onMenu, label = 'Links', lens = 'tree', buckets, onOrder, canDrag = false }: Props) {
  const density = useLayout().density
  // Row height moves every density's row by the same px; Icon size and Border width set its floor (tableRowH)
  const rowH = tableRowH(density, useRowDelta(), useTokenPx('iconSize') || 16, useTokenPx('borderW'))
  const desc = density === 'spacious'
  const state = useTable()
  const hdr = useTableUi((s) => (s.open ? 2 : 1))
  useEffect(() => commitTable, []) // a pending resize or filter is written when the table goes
  const lensOn = (lens === 'domain' || lens === 'tag' || lens === 'type') && !!buckets
  // each link once, in its first bucket (a link with two tags sorts by its first tag in bucket order)
  const bucketOf = useMemo(() => {
    const m = new Map<Id, number>()
    if (lensOn) buckets!.forEach((b, i) => b.links.forEach((l) => m.has(l.id) || m.set(l.id, i)))
    return m
  }, [lensOn, buckets])
  const filtered = useMemo(() => filterRows(links, state.filters, settings), [links, state.filters, settings])
  const rows = useMemo(
    () => sortRows(filtered, state.sort ?? null, settings, lensOn ? (l) => bucketOf.get(l.id) ?? 0 : undefined),
    [filtered, state.sort, settings, lensOn, bucketOf],
  )
  const filtering = activeFilters(state.filters) > 0
  const reorder = canDrag && !lensOn && !state.sort && !filtering
  const why = reorder
    ? 'Drag to reorder, or onto a group to move it there · Space picks up with the keyboard'
    : canDrag && !lensOn && !filtering
      ? 'Drag onto a group to move it there. Clear sort to reorder.'
      : 'Drag onto a group to move it there'
  const options = useMemo(() => ({ type: typeOptions(links, settings), tags: tagOptions(links) }), [links, settings])
  useEffect(() => {
    onOrder?.(rows)
  }, [rows, onOrder])
  useEffect(() => () => onOrder?.(null), [onOrder]) // unmounted (e.g. an empty list): no stale rows for j/k
  // a Shortname column with no shortname in it is dropped: it only pushed the titles right (P2-050)
  const anyShort = useMemo(() => links.some((l) => l.short), [links])
  const cols: Col[] = useMemo(() => {
    const base = anyShort ? COLS : COLS.filter((c) => c.key !== 'short')
    return lensOn ? [{ key: 'lens', label: LENSES.find((x) => x.id === lens)!.label }, ...base.filter((c) => c.key !== lens)] : base
  }, [anyShort, lensOn, lens])

  const wrap = useRef<HTMLDivElement>(null)
  const [vp, setVp] = useState({ top: 0, vh: 0, headH: rowH })
  // Scroll the selected row into view while rendering, once the viewport is measured (a 0 height
  // would park it just out of view); the active row renders even outside the window (below).
  const at = selectedId ? rows.findIndex((l) => l.id === selectedId) : -1
  const ready = vp.vh > 0
  const [shown, setShown] = useState<{ at: number; rows: Link[]; ready: boolean } | null>(null)
  const [jump, setJump] = useState<{ top: number } | null>(null)
  if (shown?.at !== at || shown.rows !== rows || shown.ready !== ready) {
    setShown({ at, rows, ready })
    const top = at < 0 || !ready ? vp.top : reveal(vp.top, at, rowH, vp.headH, vp.vh)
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
    // the header's own height moves with density and Row height while the viewport keeps its size (End clipped 12px)
    const head = el.querySelector('thead')
    if (head) ro.observe(head)
    return () => ro.disconnect()
  }, [hdr, rowH]) // the filter row changes the header height

  const windowed = rows.length > WINDOW_ABOVE
  const w = windowed ? windowRange(rows.length, rowH, vp.top, Math.max(0, vp.vh - vp.headH)) : { start: 0, end: rows.length, padTop: 0, padBottom: 0 }
  // one cell per column, not a colSpan: a folded (display: none) column would leave an extra empty column
  const pad = (key: string, h: number) => h > 0 && <tr key={key} className="dt-pad" aria-hidden style={{ height: h }}><td className="dt-c-sel" />{cols.map((c) => <td key={c.key} className={`dt-c-${c.key}`} />)}</tr>
  const row = (i: number) => {
    const l = rows[i]
    const lensLabel = lensOn ? buckets![bucketOf.get(l.id) ?? 0]?.label : undefined
    return <Row key={l.id} l={l} index={i} hdr={hdr} selected={l.id === selectedId} cols={cols} settings={settings} lensLabel={lensLabel} desc={desc} onSelect={onSelect} onMenu={onMenu} reorder={reorder} why={why} />
  }
  const range = (a: number, b: number) => Array.from({ length: b - a }, (_, j) => row(a + j))
  // the active row outside the window still renders, between split spacers: aria-activedescendant never dangles
  const body =
    at >= 0 && at < w.start
      ? [pad('p0', at * rowH), row(at), pad('p1', (w.start - at - 1) * rowH), ...range(w.start, w.end), pad('p2', w.padBottom)]
      : at >= w.end
        ? [pad('p0', w.padTop), ...range(w.start, w.end), pad('p1', (at - w.end) * rowH), row(at), pad('p2', (rows.length - at - 1) * rowH)]
        : [pad('p0', w.padTop), ...range(w.start, w.end), pad('p2', w.padBottom)]
  const active = at >= 0 ? optionId(rows[at].id) : undefined

  return (
    <div className="dt-wrap" ref={wrap} onScroll={(e) => {
      const top = e.currentTarget.scrollTop // read now: React nulls currentTarget before a deferred updater runs
      setVp((v) => ({ ...v, top }))
    }}>
      <table
        className={`dt${lensOn ? ' dt-lensed' : ''}`}
        role="grid"
        aria-label={label}
        aria-rowcount={rows.length + hdr}
        aria-multiselectable="true"
        tabIndex={0}
        aria-activedescendant={active}
        style={{ '--dt-h': `${rowH}px` } as CSSProperties}
      >
        <TableHead select={<HeaderCheck rows={rows} />} cols={cols} state={state} options={options} lensCol={lensOn ? COLS.find((c) => c.key === lens) as { key: ColKey; label: string } | undefined : undefined} />
        <SortableContext items={rows.map((l) => l.id)} strategy={verticalListSortingStrategy}>
          <tbody>{body}</tbody>
        </SortableContext>
      </table>
      {rows.length === 0 && (
        <EmptyState title="No links match these filters" helper="Change or clear the column filters to see links again." level={3}>
          <button type="button" className="btn" onClick={clearFilters}>Clear filters</button>
        </EmptyState>
      )}
    </div>
  )
}
