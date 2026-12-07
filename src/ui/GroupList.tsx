import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ListChevronsDownUp, ListChevronsUpDown } from 'lucide-react'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Group, Id } from '../model/types'
import { useSources } from '../storage/connect'
import { GROUP, isDragging } from './Dnd'
import { useGroupCollapse } from './groupCollapse'
import { filterGroups, groupIndex, shownTree } from './groupFilter'
import { GroupItem } from './GroupItem'
import { NavFind } from './NavFind'
import { NavSection } from './NavSection'
import { groupMenu, type GroupActions } from './navMenu'
import { useKeyHint, useNavMenu } from './useNavMenu'
import { windowRange } from './views/windowRange'
import { Tooltip } from './tooltip/Tooltip'
import { LockedNote } from './LockedNote'
import { useLocked } from './readOnly'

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
  /** the row context menu's actions */
  menuActions: GroupActions
  /** run the find text as a link search */
  onSearch(q: string): void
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

/**
 * The nav's Groups section: expand / collapse all, a find box (over FIND_FROM groups), and a collapsible
 * tree (ARIA tree over a flat list) in a capped scroller, windowed when long.
 */
export function GroupList({ groups, groupId, onGroup, onMove, menuActions, onSearch }: Props) {
  const index = useMemo(() => groupIndex(groups), [groups])
  const [q, setQ] = useState('')
  const filtering = q.trim() !== ''
  const lib = useSources((s) => s.activeId) ?? 'sample'
  const { collapsed, setOpen, expandAll, collapseAll, selAnc } = useGroupCollapse(lib, index, groupId)
  const filtered = useMemo(() => filterGroups(index, q), [index, q])
  const matches = filtered.matches
  // a filter holds its matching paths open; the stored collapse state applies again once it clears
  const rows = useMemo(() => shownTree(filtered.rows, filtering ? undefined : collapsed), [filtered, filtering, collapsed])
  const pos = useMemo(() => new Map(rows.map((r, i) => [r.id, i])), [rows])
  const field = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const pending = useRef<Id | null>(null)
  // roving tabindex: the list is one Tab stop (the last focused group, else the shown one, else the first)
  const [cur, setCur] = useState<Id | null>(null)
  // a collapse that hid the last focused row hands its stop to the nearest row still on screen above it
  const curRow = cur ? index.find((r) => r.id === cur) : undefined
  const curShown = curRow && [curRow.id, ...[...curRow.anc].reverse()].find((id) => pos.has(id))
  const stop = [curShown, groupId].find((id) => id && pos.has(id)) ?? rows[0]?.id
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
    const r = rows[i]
    if (e.key === 'ArrowUp' && i === 0 && field.current) field.current.focus()
    // tree keys: Right opens, or steps into an open branch; Left shuts, or steps out to the parent
    else if (e.key === 'ArrowRight' && r.open === false && !filtering) setOpen(r.id, true)
    else if (e.key === 'ArrowRight' && r.open) focusRow(rows[i + 1]?.id)
    else if (e.key === 'ArrowLeft' && r.open && !filtering) setOpen(r.id, false)
    else if (e.key === 'ArrowLeft' && r.anc.length) focusRow(r.anc.at(-1))
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') return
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

  const locked = useLocked()
  const key = useKeyHint()
  const menu = useNavMenu((el) => {
    const r = rows[pos.get(el.dataset.groupId ?? '') ?? -1]
    return r ? { label: r.g.name, items: groupMenu(r.g, { open: filtering ? undefined : r.open, setOpen: (o) => setOpen(r.id, o), key }, menuActions) } : null
  })

  const branches = index.some((r) => r.kids)
  const actions = branches && (
    <span className="nav-acts">
      <Tooltip label="Expand all groups">
        <button type="button" className="btn icon" aria-label="Expand all groups" onClick={expandAll}>
          <ListChevronsUpDown size={14} strokeWidth={1.5} aria-hidden />
        </button>
      </Tooltip>
      <Tooltip label="Collapse all groups (keeps the shown group's path open)">
        <button type="button" className="btn icon" aria-label="Collapse all groups" onClick={collapseAll}>
          <ListChevronsDownUp size={14} strokeWidth={1.5} aria-hidden />
        </button>
      </Tooltip>
    </span>
  )
  return (
    <NavSection id="nav-groups" title="Groups" count={index.length} actions={actions}>
      {index.length > FIND_FROM && (
        <NavFind inputRef={field} value={q} onValue={setQ} label="Find group" placeholder="Find group…" controls="nav-groups-list" onKeyDown={onFieldKey} />
      )}
      {filtering && (
        <div className="nav-none nav-status">
          <p role="status" aria-live="polite">{matches ? `${matches.toLocaleString()} ${matches === 1 ? 'group' : 'groups'}` : `No groups match “${q.trim()}”`}</p>
          {!matches && <button type="button" className="nav-link" onClick={() => onSearch(q.trim())}>Search links instead</button>}
        </div>
      )}
      {index.length === 0 && locked && <LockedNote unlock />}
      {index.length === 0 && !locked && (
        <div className="nav-none nav-status">
          <p>No groups yet. Groups hold your links.</p>
          {menuActions.newGroup && <Tooltip label="Make your first group"><button type="button" className="nav-link" onClick={menuActions.newGroup}>Add group</button></Tooltip>}
        </div>
      )}
      <div className="nav-scroll nav-groups" ref={box} onScroll={measure} {...menu.handlers}>
        <ul id="nav-groups-list" role="tree" aria-label="Groups" onKeyDown={onListKey}>
          <SortableContext items={out.map(({ i }) => GROUP + rows[i].id)} strategy={verticalListSortingStrategy}>
            {out.flatMap(({ i, gap }) => {
              const r = rows[i]
              const item = (
                <GroupItem
                  key={r.id}
                  r={r}
                  current={r.id === groupId}
                  tabIndex={r.id === stop ? 0 : -1}
                  onFocus={() => setCur(r.id)}
                  onGroup={onGroup}
                  onMove={onMove}
                  hasSel={r.open === false && selAnc.includes(r.id)}
                  onOpen={filtering ? undefined : (open) => setOpen(r.id, open)}
                />
              )
              return gap ? [<li key={`gap-${i}`} role="none" className="nav-gap" style={{ height: gap }} aria-hidden />, item] : [item]
            })}
          </SortableContext>
          {tail > 0 && <li role="none" className="nav-gap" style={{ height: tail }} aria-hidden />}
        </ul>
      </div>
      {menu.el}
    </NavSection>
  )
}
