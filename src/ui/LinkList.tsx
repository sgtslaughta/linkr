import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { BookmarkletPrompt } from './BookmarkletTip'
import type { Collection, Group, Id, Link, Settings } from '../model/types'
import { groupCounts } from '../text/count'
import { useLayout, useResolvedTheme } from '../theme/useTheme'
import { EmptyState } from './kit/EmptyState'
import { GroupHeader } from './slots/GroupHeader'
import { openDroppedFile, useExternalDrop } from './useExternalDrop'
import { openLink } from './openLink'
import { activeOption, LinkTiles, SubgroupTiles } from './views/LinkTiles'
import { TableView } from './views/TableView'
import { StartView } from './views/StartView'
import { MillerView } from './views/MillerView'
import { pathTo } from './views/miller'
import type { RowMenuAt } from './views/rowPointer'
import { RowMenu, type RowActions } from './views/RowMenu'
import type { Bucket, Lens } from '../views/lens'
import type { ViewId } from '../views/registry'
import { BulkBar, SelectionStatus } from './selection/BulkBar'
import { Tooltip } from './tooltip/Tooltip'
import { plural } from '../text/plural'
import { useLocked } from './readOnly'
import { useLibrary } from '../store/library'

export { openLink }

const noop = () => {}

interface Props {
  /** Replaces the plain "No links here." when the list is empty. */
  empty?: ReactNode
  /** Shown in place of the list while it is loading or failed to open. */
  blocked?: ReactNode
  /** Miller: add a link to the group of an empty column. */
  onAddTo?: (id: Id) => void
  /** the search the list shows (undefined when it shows a group): a new one starts at the top */
  search?: string
  /** Shows the library's archived links (the footer's Show archived button). */
  onShowArchived?: () => void
  title: string
  links: Link[]
  hidden: number
  settings: Settings
  selectedId: Id | null
  openCount: number
  /** tooltip for Open all; defaults to the group wording */
  openTitle?: string
  /** manual order in a plain, editable group view */
  canDrag: boolean
  onOpenAll(): void
  /** `bucket`: which copy was clicked, in a lens */
  onSelect(id: Id, bucket?: number): void
  /** open Move to for a link; undefined when read-only */
  onMove?: (id: Id) => void
  /** the row menu's edits; undefined when read-only */
  actions?: RowActions
  /** offered by the empty state; undefined when links can't be added here */
  onAddLink?: () => void
  /** shown above the title, e.g. search filter chips */
  filters?: ReactNode
  /** every match when `links` is a capped search result */
  total?: number
  /** the group that takes urls and files dropped on the list; null when not a plain group view */
  dropGroupId?: Id | null
  /** the plain group view's group, for the themed header; null in search and smart collections */
  group?: Group | null
  onSelectGroup?: (id: Id) => void
  onAutoGroup?: () => void
  /** lens buckets (domain, tag, type); `links` is then their unique links in order */
  buckets?: Bucket[] | null
  /** bucket of the active copy of the selected link; -1 when none */
  activeBucket?: number
  /** lens select and view switcher for the header's action row */
  tools?: ReactNode
  /** the library, for the Start view's columns */
  collection?: Collection
  /** back to the library (clears the chosen group); undefined when not in a group */
  onHome?: () => void
  /** Columns: the chosen group path changed ([] = the library) */
  onPath?: (path: Id[]) => void
  /** the routed view: cards/list, or the table */
  view?: ViewId
  /** the session lens, for the table's key column */
  lens?: Lens
  /** rows left by the table's column filters, when any are on: the count says so */
  shown?: number
  /** the table's rows in table order (its column sort), for j/k */
  onOrder?: (rows: Link[] | null) => void
  /** the visible links' ids in order (after lens, sort and column filters): the bulk bar counts hidden selections against it */
  order?: Id[]
  /** the bulk actions, in the bar shown while links are selected */
  bulk?: ReactNode
  /** opens the group's own look (the header's "Custom look" chip) */
  onEditLook?: () => void
}

export function LinkList({ title, links, hidden, settings, selectedId, openCount, openTitle, canDrag, onOpenAll, onSelect, onMove, actions, onAddLink, filters, total: totalProp, empty, dropGroupId = null, group = null, onSelectGroup = noop, onAutoGroup, buckets, activeBucket = -1, tools, blocked, onAddTo, onShowArchived, search, view = 'cards', collection, onHome, onPath, lens, onOrder, shown, order = [], bulk, onEditLook }: Props) {
  // only a search (or smart collection) passes `total`: the header says "matching", the library root "in this library"
  const kind = group ? 'group' : totalProp !== undefined ? 'search' : 'library'
  const total = totalProp ?? links.length
  const ext = useExternalDrop(dropGroupId, openDroppedFile)
  const { slots } = useResolvedTheme()
  const layout = useLayout()
  const locked = useLocked() // the locked notice stands alone: no "0 links" footer under it (T4)
  const failed = useLibrary((s) => s.openFailed) // the source didn't open: no count is coming
  const gridCell = slots.gridCell
  const table = view === 'table'
  const start = view === 'start' && !!collection && collection.groups.length > 0 && !(group && links.length === 0 && group.groups.length === 0)
  const miller = view === 'miller' && !!collection && collection.groups.length > 0 && !!onPath
  const millerPath = useMemo(() => (miller ? pathTo(collection!, group?.id ?? null) : []), [miller, collection, group?.id])
  const cards = layout.cardStyle
  const count = plural(total, 'link')
  // nothing listed: the empty state carries the next step, so the header drops the tools and the second Add link
  // the themed headers count subgroup links too: say where the rest are
  const below = group ? groupCounts(group).total - links.length : 0
  // a search's header already says how many match: its footer adds only what the header doesn't (P3-036)
  const ftCount = shown !== undefined ? `${shown.toLocaleString()} of ${count} match the column filters` : total > links.length ? `Showing the first ${links.length.toLocaleString()} of ${count}. Refine the search to see more.` : below > 0 ? `${count} here · ${below.toLocaleString()} in subgroups` : kind === 'search' ? '' : count
  const ftText = [ftCount, hidden > 0 && `${plural(hidden, 'archived link')} hidden`].filter(Boolean).join(' · ')
  // links only in subgroups: not empty, the subgroup tiles are the next step
  const none = links.length === 0 && below === 0 && !start && !miller
  const subsOnly = links.length === 0 && below > 0 && !start && !miller
  // Start: `order` is its columns' links (Shell), more than `links`
  const inView = useMemo(() => (view === 'start' ? order : links.map((l) => l.id)), [view, order, links])
  const active = activeOption(links, buckets, selectedId, activeBucket)
  // the last link (End) shows the very bottom, even of a card taller than the view
  const atEnd = !buckets && !!selectedId && selectedId === links.at(-1)?.id
  // a new search starts at the top: the old selection (say the last link, still a match) is not scrolled to
  const mainRef = useRef<HTMLElement>(null)
  const lastSearch = useRef(search)
  useEffect(() => {
    const fresh = search !== undefined && search !== lastSearch.current
    lastSearch.current = search
    if (fresh) {
      for (const el of mainRef.current?.querySelectorAll<HTMLElement>('.cards') ?? []) el.scrollTop = 0
      return
    }
    // the table reveals its own rows (under its sticky header)
    if (active && view !== 'table') document.getElementById(active)?.scrollIntoView?.({ block: atEnd ? 'end' : 'nearest' })
  }, [active, view, atEnd, search])
  // the row menu; closing it with the keyboard (or a choice) puts focus back on the list, which keeps the row selected
  const [menu, setMenu] = useState<{ l: Link; x: number; y: number } | null>(null)
  const onMenu: RowMenuAt = useCallback((l, x, y) => setMenu({ l, x, y }), [])
  const closeMenu = useCallback((refocus: boolean) => {
    setMenu(null)
    if (refocus) mainRef.current?.querySelector<HTMLElement>('[role=listbox], [role=grid]')?.focus()
  }, [])
  /** The Menu key, Shift+F10 (or the contextmenu they fire) on the focused list: the selected row's menu. */
  const keyMenu = (e: KeyboardEvent | MouseEvent) => {
    const t = e.target as HTMLElement
    const at = t.matches('[role=listbox], [role=grid]') ? document.getElementById(t.getAttribute('aria-activedescendant') ?? '') : null
    const l = at && links.find((x) => x.id === selectedId)
    if (!at || !l) return
    e.preventDefault()
    if (menu) return
    const r = at.getBoundingClientRect()
    onMenu(l, r.left + 24, r.bottom)
  }
  return (
    <main
      ref={mainRef}
      className={`main${ext.isOver ? ' drop-ext' : ''}`}
      aria-labelledby="list-title"
      tabIndex={-1}
      data-view={view}
      style={{ '--grid-cell': `${gridCell}px` } as CSSProperties}
      {...ext.handlers}
      onKeyDown={(e) => (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) && keyMenu(e)}
      onContextMenu={keyMenu}
    >
      {blocked && failed ? (
        <div className="mh">
          <h1 id="list-title">{title}</h1>
        </div>
      ) : blocked ? (
        <GroupHeader group={null} title={title} links={[]} openCount={0} onOpenAll={noop} onSelectGroup={noop} kind="library" loading />
      ) : (
        <GroupHeader
          group={group}
          title={title}
          links={links}
          total={total}
          shown={shown}
          openCount={openCount}
          openTitle={openTitle}
          onOpenAll={onOpenAll}
          onAdd={none ? undefined : onAddLink}
          onAutoGroup={none ? undefined : onAutoGroup}
          onSelectGroup={onSelectGroup}
          onHome={onHome}
          tools={none ? undefined : tools}
          kind={kind}
          lensed={!!lens && lens !== 'tree'}
          onEditLook={onEditLook}
        />
      )}
      {filters}
      <BulkBar visible={order} inView={inView} elsewhere={group ? 'in other groups' : 'not in these results'}>{bulk}</BulkBar>
      <SelectionStatus />
      {blocked ? (
        blocked
      ) : none ? (
        (empty ?? <EmptyState title={`${group?.name ?? title} is empty`} helper="Drag links here or add one." actions={onAddLink ? [{ label: 'Add link', onClick: onAddLink }] : undefined} foot={onAddLink ? <BookmarkletPrompt /> : undefined} />)
      ) : miller ? (
        <MillerView collection={collection!} path={millerPath} onPath={onPath!} onAddTo={onAddTo} selectedLinkId={selectedId} onSelectLink={onSelect} onMenu={onMenu} />
      ) : start ? (
        <StartView collection={collection!} groupId={group?.id ?? null} settings={settings} selectedId={selectedId} onSelectGroup={onSelectGroup} onMenu={onMenu} onSelect={onSelect} />
      ) : subsOnly ? (
        <div className="cards"><SubgroupTiles group={group!} onSelectGroup={onSelectGroup} /></div>
      ) : table ? (
        <TableView links={links} settings={settings} selectedId={selectedId} onSelect={onSelect} onMenu={onMenu} label={`${title} links`} lens={lens} buckets={buckets} onOrder={onOrder} canDrag={canDrag} />
      ) : (
        <div className="cards">
          <LinkTiles links={links} settings={settings} selectedId={selectedId} onSelect={onSelect} onMenu={onMenu} onMove={onMove} canDrag={canDrag} style={cards} fields={layout.cardFields} label={`${title} links`} buckets={buckets} activeBucket={activeBucket} />
          {group && <SubgroupTiles group={group} onSelectGroup={onSelectGroup} />}
        </div>
      )}
      {!blocked && !locked && <div className="ft">
        <span>{ftText}</span>
        {hidden > 0 && onShowArchived && <Tooltip label="Show the links archived in this group"><button type="button" className="btn ft-archived" onClick={onShowArchived}>Show archived</button></Tooltip>}
        {!none && <span className="ft-hint">j / k to move · Enter to open</span>}
      </div>}
      {menu && <RowMenu link={menu.l} x={menu.x} y={menu.y} actions={actions} onMove={onMove} onClose={closeMenu} />}
    </main>
  )
}
