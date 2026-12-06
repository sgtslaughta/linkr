import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Folder, FolderInput, Pin } from 'lucide-react'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Glyph } from '../icons/Glyph'
import type { Group, Id } from '../model/types'
import { useLibrary } from '../store/library'
import { GROUP, isDragging } from './Dnd'
import { filterGroups, groupIndex, type ShownRow } from './groupFilter'
import { useLongPress } from './longPress'
import { NavFind } from './NavFind'
import { openDroppedFile, useExternalDrop } from './useExternalDrop'
import { windowRange } from './views/windowRange'

/** above this many groups (all depths) the list gets a find box */
const FIND_FROM = 6
/** above this many rows on screen only the scrolled-to slice is rendered */
const WINDOW_FROM = 200

interface Props {
  groups: Group[]
  groupId: Id | null
  onGroup(id: Id): void
  /** open Move to for a group; undefined when read-only */
  onMove?: (id: Id) => void
  /** run the find text as a link search */
  onSearch(q: string): void
}

const live = (g: Group) => g.links.filter((l) => !l.archived).length
const Name = ({ r }: { r: ShownRow }) =>
  r.hit ? <>{r.name.slice(0, r.hit[0])}<mark>{r.name.slice(...r.hit)}</mark>{r.name.slice(r.hit[1])}</> : r.name

type ItemProps = { r: ShownRow; current: boolean; tabIndex: number; onFocus(): void; onGroup(id: Id): void; onMove?: (id: Id) => void }

function Item({ r, current, tabIndex, onFocus, onGroup, onMove }: ItemProps) {
  const { g, depth } = r
  const readOnly = useLibrary((s) => s.readOnly)
  const { attributes, listeners, setNodeRef, isDragging: dragging, isOver, active } = useSortable({ id: GROUP + g.id, disabled: readOnly })
  const Icon = g.name === 'Pinned' && depth === 0 ? Pin : Folder
  const drop = isOver && !dragging && active !== null
  const press = useLongPress(onMove && (() => onMove(g.id)))
  const ext = useExternalDrop(g.id, openDroppedFile)
  return (
    <li>
      <div className="nav-row">
        <button
          ref={setNodeRef}
          {...(readOnly ? {} : attributes)}
          {...listeners}
          {...press}
          {...ext.handlers}
          tabIndex={tabIndex}
          onFocus={onFocus}
          data-group-id={g.id}
          className={`nav-item${r.match ? '' : ' ctx'}${drop ? ' drop' : ''}${ext.isOver ? ' drop-ext' : ''}${dragging ? ' dragging' : ''}`}
          style={{ '--depth': depth } as CSSProperties}
          aria-current={current}
          aria-label={`${g.name}, ${live(g)} links`}
          title={readOnly ? undefined : 'Drag onto a group to nest it, onto a sibling to reorder · Space picks up, m moves'}
          onClick={() => onGroup(g.id)}
        >
          <Glyph value={g.icon ?? ''} size={16} fallback={<Icon size={16} strokeWidth={1.5} aria-hidden />} />
          <span className="name"><Name r={r} /></span>
          <span className="count">{live(g)}</span>
        </button>
        {onMove && (
          <button className="btn icon nav-move" tabIndex={-1} aria-label={`Move group ${g.name}…`} title="Move group (m)" onClick={() => onMove(g.id)}>
            <FolderInput size={14} strokeWidth={1.5} aria-hidden />
          </button>
        )}
      </div>
    </li>
  )
}

/** Row indices to render, sorted, with the pixel gap before each (and after the last). */
function slices(count: number, keep: number[], rowH: number) {
  const out: { i: number; gap: number }[] = []
  let prev = -1
  for (const i of [...new Set(keep)].filter((i) => i >= 0 && i < count).sort((a, b) => a - b)) {
    out.push({ i, gap: (i - prev - 1) * rowH })
    prev = i
  }
  return { out, tail: (count - prev - 1) * rowH }
}

/** The nav's groups: a find box (over FIND_FROM groups), a flat tree in a capped scroller, windowed when long. */
export function GroupList({ groups, groupId, onGroup, onMove, onSearch }: Props) {
  const index = useMemo(() => groupIndex(groups), [groups])
  const [q, setQ] = useState('')
  const { rows, matches } = useMemo(() => filterGroups(index, q), [index, q])
  const pos = useMemo(() => new Map(rows.map((r, i) => [r.id, i])), [rows])
  const filtering = q.trim() !== ''
  const field = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const pending = useRef<Id | null>(null)
  // roving tabindex: the list is one Tab stop (the last focused group, else the shown one, else the first)
  const [cur, setCur] = useState<Id | null>(null)
  const stop = [cur, groupId].find((id) => id && pos.has(id)) ?? rows[0]?.id
  const [view, setView] = useState({ top: 0, h: 0, rowH: 30 })

  const windowed = rows.length > WINDOW_FROM
  const { start, end } = windowRange(rows.length, view.rowH, view.top, view.h || 600)
  const keep = windowed ? Array.from({ length: end - start }, (_, k) => start + k) : [...rows.keys()]
  const { out, tail } = slices(rows.length, [...keep, pos.get(groupId ?? '') ?? -1, pos.get(stop ?? '') ?? -1], view.rowH)

  const el = (id: Id | null | undefined) => (id ? box.current?.querySelector<HTMLElement>(`[data-group-id="${CSS.escape(id)}"]`) : null)
  const measure = () => {
    const b = box.current
    const li = b?.querySelector<HTMLElement>('li:not(.nav-gap)')
    const next = { top: b?.scrollTop ?? 0, h: b?.clientHeight ?? 0, rowH: li?.offsetHeight || view.rowH }
    if (next.top !== view.top || next.h !== view.h || next.rowH !== view.rowH) setView(next)
  }
  useLayoutEffect(() => {
    measure()
    if (!pending.current) return
    const e = el(pending.current)
    pending.current = null
    e?.focus()
    e?.scrollIntoView?.({ block: 'nearest' })
  })
  // the shown group comes into view inside the scroller (not the page); a new filter starts at the top.
  // Braces: Chromium's scrollTo returns a promise, which an effect must not return.
  const reveal = () => {
    const e = el(groupId)?.closest('li')
    const b = box.current
    if (!e || !b) return
    const y = e.getBoundingClientRect().top - b.getBoundingClientRect().top
    if (y < 0 || y + e.offsetHeight > b.clientHeight) b.scrollTo?.(0, b.scrollTop + y - b.clientHeight / 2)
  }
  useEffect(() => {
    reveal()
  }, [groupId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (filtering) box.current?.scrollTo?.(0, 0)
    else reveal()
  }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  const focusRow = (id: Id | undefined) => {
    if (!id) return
    setCur(id)
    const e = el(id)
    if (!e) return void (pending.current = id)
    e.focus()
    e.scrollIntoView?.({ block: 'nearest' })
  }
  const onFieldKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'Enter') return
    e.preventDefault()
    focusRow(rows[0]?.id)
  }
  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    if (isDragging()) return // the keyboard drag owns the arrows
    const i = pos.get((e.target as HTMLElement).dataset.groupId ?? '')
    if (i === undefined) return
    if (e.key === 'ArrowUp' && i === 0 && field.current) field.current.focus()
    else if (e.key === 'Escape' && filtering) {
      setQ('')
      field.current?.focus()
    }
    else if (e.key === 'ArrowDown') focusRow(rows[i + 1]?.id)
    else if (e.key === 'ArrowUp') focusRow(rows[i - 1]?.id)
    else if (e.key === 'Home') focusRow(rows[0]?.id)
    else if (e.key === 'End') focusRow(rows.at(-1)?.id)
    else return
    e.preventDefault()
  }

  return (
    <>
      {index.length > FIND_FROM && (
        <NavFind inputRef={field} value={q} onValue={setQ} label="Find group" placeholder="Find group…" controls="nav-groups-list" onKeyDown={onFieldKey} />
      )}
      {filtering && (
        <div className="nav-none nav-status">
          <p role="status" aria-live="polite">{matches ? `${matches.toLocaleString()} ${matches === 1 ? 'group' : 'groups'}` : `No groups match '${q.trim()}'`}</p>
          {!matches && <button type="button" className="nav-link" onClick={() => onSearch(q.trim())}>Search links instead</button>}
        </div>
      )}
      <div className="nav-scroll nav-groups" ref={box} onScroll={measure}>
        <ul id="nav-groups-list" aria-label="Groups" onKeyDown={onListKey}>
          <SortableContext items={out.map(({ i }) => GROUP + rows[i].id)} strategy={verticalListSortingStrategy}>
            {out.flatMap(({ i, gap }) => {
              const r = rows[i]
              const item = <Item key={r.id} r={r} current={r.id === groupId} tabIndex={r.id === stop ? 0 : -1} onFocus={() => setCur(r.id)} onGroup={onGroup} onMove={onMove} />
              return gap ? [<li key={`gap-${i}`} className="nav-gap" style={{ height: gap }} aria-hidden />, item] : [item]
            })}
          </SortableContext>
          {tail > 0 && <li className="nav-gap" style={{ height: tail }} aria-hidden />}
        </ul>
      </div>
    </>
  )
}
