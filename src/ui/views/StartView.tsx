import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react'
import { ChevronDown, ExternalLink } from 'lucide-react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Collection, Id, Settings } from '../../model/types'
import { isSafeUrl } from '../../model/url'
import { useLayout } from '../../theme/useTheme'
import { useLibrary } from '../../store/library'
import { copyId, GROUP, PINNED } from '../Dnd'
import { useOpenTabs } from '../PopupGuide'
import type { RowMenuAt } from './rowPointer'
import { columnsOf, idsOf, SHOWN, type Col } from './startCols'
import { StartLink } from './StartLink'

interface Props {
  collection: Collection
  groupId: Id | null
  settings: Settings
  /** the link j/k chose: marked, scrolled into view */
  selectedId?: Id | null
  /** a heading was chosen; defaults to selecting the group in the library */
  onSelectGroup?: (id: Id) => void
  /** right click on a link: the row menu */
  onMenu?: RowMenuAt
  /** the link the detail pane shows (Ctrl+click, a menu); defaults to selecting it in the library */
  onSelect?: (id: Id) => void
}

const selectLink = (id: Id) => useLibrary.getState().select({ linkId: id })

/**
 * Start page: one column of links per group, a launchpad. Click opens in a new tab; Ctrl/Shift+click
 * multi-select. Links drag onto another column (its group), a link (its place) or a nav group.
 */
export function StartView({ collection, groupId, settings, selectedId = null, onSelectGroup, onMenu, onSelect = selectLink }: Props) {
  const cols = useMemo(() => columnsOf(collection, groupId), [collection, groupId])
  const layout = useLayout()
  const [more, setMore] = useState<Set<string>>(new Set())
  const [shut, setShut] = useState<Set<string>>(new Set())
  const [, guide, openList] = useOpenTabs([], settings.openTabsConfirmAbove)
  useEffect(() => {
    if (selectedId) document.querySelector('.start [aria-current=true]')?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedId])
  const flip = (set: Set<string>, key: string) => {
    const n = new Set(set)
    if (!n.delete(key)) n.add(key)
    return n
  }
  const isOpen = (c: Col) => more.has(c.key) || c.links.findIndex((l) => l.id === selectedId) >= SHOWN
  // Shift+click ranges over what is on screen, column by column
  const visible = idsOf(cols.map((c) => ({ links: isOpen(c) ? c.links : c.links.slice(0, SHOWN) })))
  const getOrder = () => visible
  const pick = onSelectGroup ?? ((id: Id) => useLibrary.getState().select({ groupId: id, linkId: null }))
  const template = layout.columns === 'auto' ? 'repeat(auto-fill, minmax(220px, 1fr))' : `repeat(${layout.columns}, minmax(0, 1fr))`
  return (
    <div className="start" style={{ '--start-cols': template } as CSSProperties}>
      {cols.map((c) => {
        // a selected link beyond the first 12 keeps its column open
        const open = isOpen(c)
        const hidden = open ? 0 : Math.max(0, c.links.length - SHOWN)
        return (
          <Column key={c.key} col={c} selectedId={selectedId} shut={shut.has(c.key)} hidden={hidden} open={open}
            onPick={c.id ? () => pick(c.id as Id) : undefined}
            onMore={() => setMore(flip(more, c.key))} onShut={() => setShut(flip(shut, c.key))}
            onOpenAll={() => openList(c.links.map((l) => l.url))} onMenu={onMenu} order={getOrder} onSelect={onSelect} />
        )
      })}
      {guide}
    </div>
  )
}

interface ColProps {
  col: Col
  selectedId: Id | null
  shut: boolean
  hidden: number
  open: boolean
  onPick?: () => void
  onMore(): void
  onShut(): void
  onOpenAll(): void
  onMenu?: RowMenuAt
  order(): Id[]
  onSelect(id: Id): void
}

/** A column: its whole box is a drop target for its group (Pinned: a no-op drop), its links reorder. */
function Column({ col, selectedId, shut, hidden, open, onPick, onMore, onShut, onOpenAll, onMenu, order, onSelect }: ColProps) {
  const hid = useId()
  const lid = useId()
  const ro = useLibrary((s) => s.readOnly)
  const pinned = !col.id
  const { setNodeRef, isOver } = useDroppable({ id: col.id ? copyId(GROUP + col.id, 'start') : PINNED, disabled: ro })
  const shown = open ? col.links : col.links.slice(0, SHOWN)
  const safe = col.links.filter((l) => isSafeUrl(l.url)).length
  const items = useMemo(() => shown.map((l) => (pinned ? copyId(l.id, 'pin') : l.id)), [shown, pinned])
  return (
    <section ref={setNodeRef} className={`start-col${isOver && !pinned ? ' drop' : ''}`} aria-labelledby={hid} data-shut={shut || undefined}>
      <div className="start-h">
        <button type="button" className="start-fold" aria-expanded={!shut} aria-controls={lid} aria-label={`${shut ? 'Expand' : 'Collapse'} ${col.name}`} onClick={onShut}>
          <ChevronDown size={16} aria-hidden />
        </button>
        <h2 id={hid}>
          {onPick ? <button type="button" className="start-pick" onClick={onPick} title={`Show ${col.name}`}>{col.name}</button> : col.name}
        </h2>
        <span className="start-n">{col.links.length}</span>
        <button type="button" className="start-all" onClick={onOpenAll} disabled={!safe} aria-label={`Open all ${safe} in ${col.name}`} title={`Open all ${safe} links in new tabs`}>
          <ExternalLink size={14} aria-hidden />
        </button>
      </div>
      <div id={lid} className="start-body">
        {shown.length === 0 && <p className="start-empty">No links</p>}
        <ul>
          <SortableContext items={items} strategy={verticalListSortingStrategy}>
            {shown.map((l) => <StartLink key={l.id} l={l} pinned={pinned} current={l.id === selectedId} order={order} onSelect={onSelect} onMenu={onMenu} />)}
          </SortableContext>
        </ul>
        {(hidden > 0 || (open && col.links.length > SHOWN)) && (
          <button type="button" className="start-more" onClick={onMore}>
            {hidden > 0 ? `Show ${hidden} more` : 'Show fewer'}
          </button>
        )}
      </div>
    </section>
  )
}
