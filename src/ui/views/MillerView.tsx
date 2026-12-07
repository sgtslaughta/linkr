import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronLeft } from 'lucide-react'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Collection, Group, Id, Link } from '../../model/types'
import { findGroup } from '../../model/tree'
import { sortedLinks } from '../../model/sort'
import { isSafeUrl } from '../../model/url'
import { copyId, GROUP, isDragging } from '../Dnd'
import { openLink } from '../openLink'
import { toast } from '../kit/toast'
import { millerColumns, type MillerColumn } from './miller'
import { MillerGroup, MillerLink, UNSAFE } from './MillerItem'
import type { RowMenuAt } from './rowPointer'
import { Tip } from '../tooltip/Tip'
/** Below this width only the last column shows, with a back control. */
const PHONE = 560

type Item = { kind: 'group'; g: Group } | { kind: 'link'; l: Link }
const idOf = (i: Item) => (i.kind === 'group' ? i.g.id : i.l.id)
/** dnd-kit ids: a group here is also in the nav, so it carries `@miller` */
const dragId = (i: Item) => (i.kind === 'group' ? copyId(GROUP + i.g.id, 'miller') : i.l.id)

interface Props {
  collection: Collection
  /** selected group ids from the root */
  path: Id[]
  onPath(path: Id[]): void
  selectedLinkId: Id | null
  onSelectLink(id: Id): void
  /** right click on a link: the row menu */
  onMenu?: RowMenuAt
  /** add a link to an empty column's group; omitted when read-only */
  onAddTo?: (id: Id) => void
}

/** Narrow when the element is under PHONE px wide; wide where ResizeObserver is missing. */
function useNarrow(ref: React.RefObject<HTMLElement | null>) {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((es) => setNarrow(es[es.length - 1].contentRect.width < PHONE))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return narrow
}

/**
 * Miller columns: a column per level of the group tree; the last also lists the group's links.
 * Links multi-select (Ctrl/Shift+click, Space, Shift+arrows) and drag onto any group here or in the nav;
 * groups drag like nav groups (nest, or reorder among siblings).
 */
export function MillerView({ collection, path, onPath, selectedLinkId, onSelectLink, onMenu, onAddTo }: Props) {
  const cols = useMemo(() => millerColumns(collection, path), [collection, path])
  const root = useRef<HTMLDivElement>(null)
  const focusNext = useRef<Id | null>(null)
  const narrow = useNarrow(root)
  const title = (c: MillerColumn) => (c.parentId && findGroup(collection, c.parentId)?.name) || 'Library'
  const first = cols.length - 1

  // scroll to the last column only when the path (or width mode) changes, not on every render
  const key = path.join('/')
  useEffect(() => {
    const el = root.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [key, narrow])
  useEffect(() => {
    const el = root.current
    if (!el) return
    const id = focusNext.current
    focusNext.current = null
    if (id) el.querySelector<HTMLElement>(`[data-oid="${id}"]`)?.focus()
  }, [cols, narrow])
  // Shift+arrows move the cursor from outside: focus follows it within the links column
  useEffect(() => {
    const el = root.current
    if (selectedLinkId && el?.contains(document.activeElement) && document.activeElement?.matches('.miller-link')) {
      el.querySelector<HTMLElement>(`[data-oid="${selectedLinkId}"]`)?.focus()
    }
  }, [selectedLinkId])

  const itemsOf = (c: MillerColumn): Item[] => [
    ...c.groups.map((g): Item => ({ kind: 'group', g })),
    ...c.links.map((l): Item => ({ kind: 'link', l })),
  ]

  const enter = (i: number, g: Group) => {
    const deeper = g.id === cols[i].selected ? cols[i + 1]?.selected : null
    if (deeper) {
      // keep the deeper selection: just move focus to it
      root.current?.querySelector<HTMLElement>(`[data-oid="${deeper}"]`)?.focus()
      return
    }
    const kid = g.groups[0]
    const firstLink = sortedLinks(g, false)[0]
    focusNext.current = kid?.id ?? firstLink?.id ?? null
    onPath([...path.slice(0, i), g.id, ...(kid ? [kid.id] : [])])
  }
  const back = (i: number, isLink: boolean) => {
    if (narrow) {
      // only the last column is shown: go up a level, focus the group we left
      focusNext.current = path[path.length - 1] ?? null
      onPath(path.slice(0, -1))
      return
    }
    const sel = cols[i - 1]?.selected ?? null
    if (isLink && i >= path.length) {
      // from the links column the path is unchanged: keep the chosen link, just move focus
      if (sel) root.current?.querySelector<HTMLElement>(`[data-oid="${sel}"]`)?.focus()
      return
    }
    focusNext.current = sel
    onPath(path.slice(0, i))
  }
  const open = (l: Link) => (isSafeUrl(l.url) ? openLink(l.url) : toast(UNSAFE))

  const onKey = (e: KeyboardEvent<HTMLElement>, i: number, items: Item[], at: number) => {
    if (isDragging()) return // the keyboard drag owns the arrows
    const item = items[at]
    const go = (to: number) => {
      const n = items[to]
      if (!n) return
      e.preventDefault()
      focusNext.current = idOf(n)
      if (n.kind === 'group') onPath([...path.slice(0, i), n.g.id])
      else onSelectLink(n.l.id)
      e.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-oid="${idOf(n)}"]`)?.focus()
    }
    if (e.key === 'ArrowDown') go(at + 1)
    else if (e.key === 'ArrowUp') go(at - 1)
    else if (e.key === 'ArrowRight' && item.kind === 'group') {
      e.preventDefault()
      enter(i, item.g)
    } else if (e.key === 'ArrowLeft' && i > 0) {
      e.preventDefault()
      back(i, item.kind === 'link')
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (item.kind === 'group') enter(i, item.g)
      else open(item.l)
    }
  }

  const shown = narrow ? cols.slice(first) : cols
  // only groups to pick from, none picked: the empty space beside the columns says what comes next (P1-036)
  const last = cols[first]
  const hint = !last.selected && last.groups.length > 0 && last.links.length === 0
  return (
    <div className={`miller${narrow ? ' miller-narrow' : ''}`} ref={root}>
      {narrow && cols.length > 1 && (
        <button type="button" className="miller-back" onClick={() => onPath(path.slice(0, -1))}>
          <ChevronLeft size={16} aria-hidden />
          Back to {title(cols[first - 1])}
        </button>
      )}
      <div className="miller-cols">
        {shown.map((c) => {
          const i = cols.indexOf(c)
          const items = itemsOf(c)
          const name = title(c)
          const sorted = !!c.parentId && (findGroup(collection, c.parentId)?.sort ?? 'manual') !== 'manual'
          const anchor = items.findIndex((x) => (x.kind === 'group' ? x.g.id === c.selected : x.l.id === selectedLinkId))
          return items.length === 0 ? (
            <section className="miller-col" key={i} aria-label={name}>
              <p className="miller-empty">
                {name} is empty. Drag links here or add one.
                {c.parentId && onAddTo && <Tip id="addLink"><button type="button" className="btn" onClick={() => onAddTo(c.parentId!)}>Add link</button></Tip>}
              </p>
            </section>
          ) : (
            <div className="miller-col" key={i} role="grid" aria-label={name} aria-multiselectable="true">
              <SortableContext items={items.map(dragId)} strategy={verticalListSortingStrategy}>
                {items.map((it, at) => {
                  const id = idOf(it)
                  const roving = { 'data-oid': id, tabIndex: at === Math.max(anchor, 0) ? 0 : -1, onKeyDown: (e: KeyboardEvent<HTMLElement>) => onKey(e, i, items, at) }
                  return it.kind === 'group' ? (
                    <MillerGroup key={id} g={it.g} selected={c.selected === id} roving={roving} onClick={() => onPath([...path.slice(0, i), id])} />
                  ) : (
                    <MillerLink key={id} l={it.l} sorted={sorted} current={selectedLinkId === id} roving={roving} onSelect={onSelectLink} onOpen={open} onMenu={onMenu} />
                  )
                })}
              </SortableContext>
            </div>
          )
        })}
        {!narrow && hint && <p className="miller-hint">Choose a group to see its links</p>}
      </div>
    </div>
  )
}
