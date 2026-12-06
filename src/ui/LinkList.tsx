import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { ExternalLink, FolderInput, GripVertical } from 'lucide-react'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Group, Id, Link, Settings } from '../model/types'
import { hostOf } from '../model/url'
import { collectLinks } from '../model/tree'
import { useLayout, useResolvedTheme } from '../theme/useTheme'
import { LinkGlyph } from './slots/LinkGlyph'
import { ShortName } from './slots/ShortName'
import { TagDisplay } from './slots/TagDisplay'
import { useLongPress } from './longPress'
import { EmptyState } from './kit/EmptyState'
import { GroupHeader } from './slots/GroupHeader'
import { openDroppedFile, useExternalDrop } from './useExternalDrop'
import { openLink } from './openLink'
import { activeOption, BucketGroup, LinkTiles, optionId, SubgroupTiles, typeLabel } from './views/LinkTiles'
import { TableView } from './views/TableView'
import type { Bucket, Lens } from '../views/lens'
import type { ViewId } from '../views/registry'

export { openLink }

const noop = () => {}

interface Props {
  /** Replaces the plain "No links here." when the list is empty. */
  empty?: ReactNode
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
  /** the routed view: cards/list, or the table */
  view?: ViewId
  /** the session lens, for the table's key column */
  lens?: Lens
  /** the table's rows in table order (its column sort), for j/k */
  onOrder?: (rows: Link[] | null) => void
}

type RowProps = { l: Link; settings: Settings; selected: boolean; canDrag: boolean; bucket?: number } & Pick<Props, 'onSelect' | 'onMove'>

function Row({ l, settings, selected, canDrag, onSelect, onMove, bucket }: RowProps) {
  const id = optionId(l.id, bucket)
  // a lens can show a link twice: its sortable id must stay unique (drag is off there)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: bucket === undefined ? l.id : id, disabled: !canDrag })
  const press = useLongPress(onMove && (() => onMove(l.id)))
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
      id={id}
      role="option"
      aria-selected={selected}
      className={`row${isDragging ? ' dragging' : ''}`}
      onClick={() => onSelect(l.id, bucket)}
      onDoubleClick={() => openLink(l.url)}
      {...press}
    >
      {canDrag && (
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          tabIndex={selected ? 0 : -1}
          className="grip"
          aria-label={`Drag ${l.title}`}
          title="Drag to reorder, or onto a group to move it there · Space picks up with the keyboard"
          onClick={(e) => e.stopPropagation()}
        >
          <GripVertical size={16} strokeWidth={1.5} aria-hidden />
        </button>
      )}
      <span className="no"><ShortName link={l} /></span>
      <span className="t">
        <LinkGlyph link={l} />
        <span className="title">{l.title}</span>
        <small>{hostOf(l.url)}</small>
      </span>
      <span className="ty col-type">{typeLabel(l, settings)}</span>
      <span className="tags col-tags">
        {l.tags?.slice(0, 2).map((t) => <TagDisplay key={t} tag={t} settings={settings} />)}
      </span>
      {onMove && (
        <button
          className="btn icon row-move"
          tabIndex={selected ? 0 : -1}
          aria-label={`Move ${l.title} to…`}
          title="Move to another group (m)"
          onClick={(e) => (e.stopPropagation(), onMove(l.id))}
        >
          <FolderInput size={16} strokeWidth={1.5} aria-hidden />
        </button>
      )}
      <button className="btn icon row-open" tabIndex={selected ? 0 : -1} aria-label={`Open ${l.title}`} title={`Open ${l.title} in a new tab`} onClick={() => openLink(l.url)}>
        <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
      </button>
    </li>
  )
}

export function LinkList({ title, links, hidden, settings, selectedId, openCount, openTitle, canDrag, onOpenAll, onSelect, onMove, onAddLink, filters, total = links.length, empty, dropGroupId = null, group = null, onSelectGroup = noop, onAutoGroup, buckets, activeBucket = -1, tools, view = 'cards', lens, onOrder }: Props) {
  const ext = useExternalDrop(dropGroupId, openDroppedFile)
  const { slots } = useResolvedTheme()
  const layout = useLayout()
  const gridCell = slots.gridCell
  const table = view === 'table'
  const cards = !table && layout.cardStyle !== 'list' ? layout.cardStyle : null
  const count = `${total.toLocaleString()} ${total === 1 ? 'link' : 'links'}`
  // the themed headers count subgroup links too: say where the rest are
  const below = group ? collectLinks(group, true).length - links.length : 0
  const active = activeOption(links, buckets, selectedId, activeBucket)
  useEffect(() => {
    // the table reveals its own rows (under its sticky header)
    if (active && view !== 'table') document.getElementById(active)?.scrollIntoView?.({ block: 'nearest' })
  }, [active, view])
  const row = (l: Link, bucket?: number) => (
    <Row key={l.id} l={l} settings={settings} selected={l.id === selectedId} canDrag={canDrag && bucket === undefined} onSelect={onSelect} onMove={onMove} bucket={bucket} />
  )

  return (
    <main className={`main${ext.isOver ? ' drop-ext' : ''}`} aria-labelledby="list-title" tabIndex={-1} data-view={view} style={{ '--grid-cell': `${gridCell}px` } as CSSProperties} {...ext.handlers}>
      {filters}
      <GroupHeader
        group={group}
        title={title}
        links={links}
        total={total}
        openCount={openCount}
        openTitle={openTitle}
        onOpenAll={onOpenAll}
        onAdd={onAddLink}
        onAutoGroup={onAutoGroup}
        onSelectGroup={onSelectGroup}
        tools={tools}
      />
      {!cards && !table && <div className="cols" aria-hidden>
        <span className="cap">Catalog no.</span>
        <span className="cap">Title</span>
        <span className="cap col-type">Type</span>
        <span className="cap col-tags">Tags</span>
      </div>}
      {links.length === 0 ? (
        (empty ?? <EmptyState title="No links here" helper="Add a link with + Link, drop a URL here, or move links in with Move to.">
          {onAddLink && (
            <button className="btn" onClick={onAddLink} title="Add a link to this group">
              + Link
            </button>
          )}
        </EmptyState>)
      ) : table ? (
        <TableView links={links} settings={settings} selectedId={selectedId} onSelect={onSelect} label={`${title} links`} lens={lens} buckets={buckets} onOrder={onOrder} />
      ) : cards ? (
        <div className="cards">
          <LinkTiles links={links} settings={settings} selectedId={selectedId} onSelect={onSelect} onMove={onMove} style={cards} fields={layout.cardFields} label={`${title} links`} buckets={buckets} activeBucket={activeBucket} />
          {group && <SubgroupTiles group={group} onSelectGroup={onSelectGroup} />}
        </div>
      ) : buckets ? (
        <ul className="rows rows-lens" role="listbox" aria-label={`${title} links`} tabIndex={0} aria-activedescendant={active}>
          {buckets.map((b, i) => (
            <BucketGroup key={b.key} b={b}>
              <ul role="none" className="bucket-l">{b.links.map((l) => row(l, i))}</ul>
            </BucketGroup>
          ))}
        </ul>
      ) : (
        <ul className={`rows${canDrag ? ' sortable' : ''}`} role="listbox" aria-label={`${title} links`} tabIndex={0} aria-activedescendant={active}>
          <SortableContext items={links.map((l) => l.id)} strategy={verticalListSortingStrategy}>
            {links.map((l) => row(l))}
          </SortableContext>
        </ul>
      )}
      <div className="ft">
        <span>
          {total > links.length ? `Showing the first ${links.length.toLocaleString()} of ${count}. Refine the search to see more.` : below > 0 ? `${count} here · ${below.toLocaleString()} in subgroups` : count}
          {hidden > 0 && ` · ${hidden} archived hidden`}
        </span>
        <span className="ft-hint">j / k to move · Enter to open</span>
      </div>
    </main>
  )
}
