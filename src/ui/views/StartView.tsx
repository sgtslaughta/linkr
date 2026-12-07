import { useEffect, useId, useMemo, useRef, type CSSProperties } from 'react'
import { ChevronDown, ChevronsUpDown, ExternalLink, ListCollapse } from 'lucide-react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Collection, Id, Settings } from '../../model/types'
import { isSafeUrl } from '../../model/url'
import { useLayout } from '../../theme/useTheme'
import { useLibrary } from '../../store/library'
import { copyId, GROUP, PINNED } from '../Dnd'
import { useOpenTabs } from '../PopupGuide'
import type { RowMenuAt } from './rowPointer'
import { columnsOf, flipFold, isOpen, SHOWN, useStartFold, type Col } from './startCols'
import { StartLink } from './StartLink'
import { StartSection } from './StartSection'
import { isSectionOpen, sectionsUnder, setSections, useSections } from './startSections'
import { Tooltip } from '../tooltip/Tooltip'
import { gate } from '../kit/gate'
import { formatCount } from '../../text/count'
import { plural } from '../../text/plural'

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
/** the phone layout's width (start.css @container max-width: 559px) */
const PHONE = 560

/**
 * Start page: one column of links per group, a launchpad. Click opens in a new tab; Ctrl/Shift+click
 * multi-select. Links drag onto another column (its group), a link (its place) or a nav group.
 */
export function StartView({ collection, groupId, settings, selectedId = null, onSelectGroup, onMenu, onSelect = selectLink }: Props) {
  const cols = useMemo(() => columnsOf(collection, groupId), [collection, groupId])
  const layout = useLayout()
  const { more, shut } = useStartFold()
  // a fresh Start opens with every column folded as designed
  useEffect(() => () => useStartFold.setState({ more: new Set(), shut: new Set() }), [])
  // column folds exist in the phone layout only (start.css): wider, every column shows, so none stay off screen
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = root.current?.closest('.main') ?? root.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((es) => {
      if (es[es.length - 1].contentRect.width >= PHONE && useStartFold.getState().shut.size) useStartFold.setState({ shut: new Set() })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // masonry (P3-045): each column spans the grid's small rows its height needs, so a short column sits under a
  // short one instead of below the tallest in its row; DOM (and Tab) order stays column by column
  useEffect(() => {
    const el = root.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((es) => {
      const cs = getComputedStyle(el)
      const unit = Number.parseFloat(cs.gridAutoRows) || 0
      if (!unit) return
      for (const e of es) {
        const col = e.target as HTMLElement
        const h = e.borderBoxSize?.[0]?.blockSize ?? col.offsetHeight
        col.style.gridRowEnd = `span ${Math.max(1, Math.ceil((h + (Number.parseFloat(getComputedStyle(col).marginBottom) || 0)) / unit))}`
      }
    })
    const watch = () => el.querySelectorAll(':scope > .start-col').forEach((c) => ro.observe(c))
    watch()
    el.dataset.masonry = ''
    const mo = new MutationObserver(watch)
    mo.observe(el, { childList: true })
    return () => {
      ro.disconnect()
      mo.disconnect()
      delete el.dataset.masonry
    }
  }, [])
  const [, guide, openList] = useOpenTabs([], settings.openTabsConfirmAbove)
  useEffect(() => {
    if (selectedId) document.querySelector('.start [aria-current=true]')?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedId])
  const pick = onSelectGroup ?? ((id: Id) => useLibrary.getState().select({ groupId: id, linkId: null }))
  const template = layout.columns === 'auto' ? 'repeat(auto-fill, minmax(220px, 1fr))' : `repeat(${layout.columns}, minmax(0, 1fr))`
  return (
    <div ref={root} className="start" style={{ '--start-cols': template } as CSSProperties}>
      {cols.map((c) => {
        const open = isOpen(c, more, selectedId)
        const hidden = open ? 0 : Math.max(0, c.links.length - SHOWN)
        return (
          <Column key={c.key} col={c} selectedId={selectedId} shut={shut.has(c.key)} hidden={hidden} open={open}
            onPick={c.id ? () => pick(c.id as Id) : undefined}
            onMore={() => flipFold('more', c.key)} onShut={() => flipFold('shut', c.key)}
            onOpenAll={() => openList(c.all.map((l) => l.url))} onMenu={onMenu} onSelect={onSelect} />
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
  onSelect(id: Id): void
}

/** A column: its whole box is a drop target for its group (Pinned: a no-op drop), its links reorder. */
function Column({ col, selectedId, shut, hidden, open, onPick, onMore, onShut, onOpenAll, onMenu, onSelect }: ColProps) {
  const hid = useId()
  const lid = useId()
  const ro = useLibrary((s) => s.readOnly)
  const pinned = !col.id
  const { setNodeRef, isOver } = useDroppable({ id: col.id ? copyId(GROUP + col.id, col.key.startsWith('in:') ? 'in' : 'start') : PINNED, disabled: ro })
  const shown = open ? col.links : col.links.slice(0, SHOWN)
  const safe = col.all.filter((l) => isSafeUrl(l.url)).length
  const subs = sectionsUnder(col.groups)
  const anyShut = useSections((s) => subs.some(({ g, depth }) => !isSectionOpen(s, g, depth)))
  const items = shown.map((l) => (pinned ? copyId(l.id, 'pin') : l.id))
  return (
    <section ref={setNodeRef} className={`start-col${isOver && !pinned ? ' drop' : ''}`} aria-labelledby={hid} data-shut={shut || undefined}>
      <div className="start-h">
        <Tooltip label={`${shut ? 'Expand' : 'Collapse'} ${col.name}`}>
          <button type="button" className="start-fold" aria-expanded={!shut} aria-controls={lid} aria-label={`${shut ? 'Expand' : 'Collapse'} ${col.name}`} onClick={onShut}>
            <ChevronDown size={16} aria-hidden />
          </button>
        </Tooltip>
        <h2 id={hid}>
          {onPick ? <Tooltip label={`Show ${col.name}`}><button type="button" className="start-pick" onClick={onPick}>{col.name}</button></Tooltip> : col.name}
        </h2>
        {/* R1 (P2-009): the group's own count, as in the sidebar; its subgroups' links named apart */}
        {/* with subgroups the count is a line of its own under the name: the name always wins (P3-013) */}
        {col.all.length > col.links.length ? (
          <span className="start-n start-n-split">{`${formatCount(col.links.length)} here · ${formatCount(col.all.length - col.links.length)} in subgroups`}</span>
        ) : (
          <span className="start-n">{formatCount(col.all.length)}</span>
        )}
        {subs.length > 0 && (
          <Tooltip label={anyShut ? 'Expand all subgroups' : 'Collapse all subgroups'}>
            <button type="button" className="start-all" onClick={() => setSections(subs.map(({ g }) => g.id), anyShut)}
              aria-label={`${anyShut ? 'Expand' : 'Collapse'} all in ${col.name}`}>
              {anyShut ? <ChevronsUpDown size={16} aria-hidden /> : <ListCollapse size={16} aria-hidden />}
            </button>
          </Tooltip>
        )}
        <Tooltip label={safe ? `Open all ${plural(safe, 'link')} in new tabs` : 'No links to open'}>
          <button type="button" className="start-all" {...gate(!safe, onOpenAll)} aria-label={`Open all ${safe} in ${col.name}`}>
            <ExternalLink size={14} aria-hidden />
          </button>
        </Tooltip>
      </div>
      <div id={lid} className="start-body">
        {col.all.length === 0 && <p className="start-empty">No links</p>}
        <ul>
          <SortableContext items={items} strategy={verticalListSortingStrategy}>
            {shown.map((l) => <StartLink key={l.id} l={l} pinned={pinned} sorted={col.sorted} current={l.id === selectedId} onSelect={onSelect} onMenu={onMenu} />)}
          </SortableContext>
        </ul>
        {(hidden > 0 || (open && col.links.length > SHOWN)) && (
          <button type="button" className="start-more" onClick={onMore}>
            {hidden > 0 ? `Show ${hidden} more` : 'Show fewer'}
          </button>
        )}
        {col.groups.map((g) => <StartSection key={g.id} g={g} depth={1} selectedId={selectedId} onSelect={onSelect} onMenu={onMenu} />)}
      </div>
    </section>
  )
}
