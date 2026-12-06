import { useEffect, type ReactNode } from 'react'
import { ExternalLink, FolderInput, GripVertical } from 'lucide-react'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Id, Link, Settings } from '../model/types'
import { hostOf, isSafeUrl } from '../model/url'
import { LinkIcon } from '../icons/LinkIcon'
import { useLongPress } from './longPress'
import { EmptyState } from './kit/EmptyState'
import { useShortcutHint } from '../keys/useShortcutHint'
import { openDroppedFile, useExternalDrop } from './useExternalDrop'

export const catalogNo = (l: Link) => (l.short ? `LR-${l.short.toUpperCase()}` : '')

export function openLink(url: string) {
  if (isSafeUrl(url)) window.open(url, '_blank', 'noopener,noreferrer')
}

export function TagChip({ tag, settings }: { tag: string; settings: Settings }) {
  const color = settings.tags[tag]?.color
  return (
    <span className="tag">
      <i className="swatch" style={color ? { background: color } : undefined} />
      {tag}
    </span>
  )
}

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
  onSelect(id: Id): void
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
}

type RowProps = { l: Link; settings: Settings; selected: boolean; canDrag: boolean } & Pick<Props, 'onSelect' | 'onMove'>

function Row({ l, settings, selected, canDrag, onSelect, onMove }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: l.id, disabled: !canDrag })
  const press = useLongPress(onMove && (() => onMove(l.id)))
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
      id={`row-${l.id}`}
      role="option"
      aria-selected={selected}
      className={`row${isDragging ? ' dragging' : ''}`}
      onClick={() => onSelect(l.id)}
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
      <span className="no">{catalogNo(l)}</span>
      <span className="t">
        <span className="fav">
          <LinkIcon key={l.id + l.url} link={l} size={20} iconService={settings.iconService} />
        </span>
        <span className="title">{l.title}</span>
        <small>{hostOf(l.url)}</small>
      </span>
      <span className="ty col-type">{l.type}</span>
      <span className="tags col-tags">
        {l.tags?.slice(0, 2).map((t) => <TagChip key={t} tag={t} settings={settings} />)}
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
      <button className="btn icon row-open" aria-label={`Open ${l.title}`} title={`Open ${l.title} in a new tab`} onClick={() => openLink(l.url)}>
        <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
      </button>
    </li>
  )
}

export function LinkList({ title, links, hidden, settings, selectedId, openCount, openTitle, canDrag, onOpenAll, onSelect, onMove, onAddLink, filters, total = links.length, empty, dropGroupId = null }: Props) {
  const ext = useExternalDrop(dropGroupId, openDroppedFile)
  const openKey = useShortcutHint('openGroup')
  const count = `${total.toLocaleString()} ${total === 1 ? 'link' : 'links'}`
  useEffect(() => {
    if (selectedId) document.getElementById(`row-${selectedId}`)?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedId])

  const active = links.some((l) => l.id === selectedId) ? `row-${selectedId}` : undefined
  return (
    <main className={`main${ext.isOver ? ' drop-ext' : ''}`} aria-labelledby="list-title" tabIndex={-1} {...ext.handlers}>
      {filters}
      <div className="mh">
        <h1 id="list-title">{title}</h1>
        <span className="n" role="status">{count}</span>
        {openCount > 0 && (
          <button className="btn pri" onClick={onOpenAll} title={`${openTitle ?? 'Open every link in this group and its subgroups in new tabs'} (${openKey})`}>
            <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
            Open all {openCount} in tabs
          </button>
        )}
      </div>
      <div className="cols" aria-hidden>
        <span className="cap">Catalog no.</span>
        <span className="cap">Title</span>
        <span className="cap col-type">Type</span>
        <span className="cap col-tags">Tags</span>
      </div>
      {links.length === 0 ? (
        (empty ?? <EmptyState title="No links here" helper="Add a link with + Link, drop a URL here, or move links in with Move to.">
          {onAddLink && (
            <button className="btn" onClick={onAddLink} title="Add a link to this group">
              + Link
            </button>
          )}
        </EmptyState>)
      ) : (
        <ul className={`rows${canDrag ? ' sortable' : ''}`} role="listbox" aria-label={`${title} links`} tabIndex={0} aria-activedescendant={active}>
          <SortableContext items={links.map((l) => l.id)} strategy={verticalListSortingStrategy}>
            {links.map((l) => (
              <Row key={l.id} l={l} settings={settings} selected={l.id === selectedId} canDrag={canDrag} onSelect={onSelect} onMove={onMove} />
            ))}
          </SortableContext>
        </ul>
      )}
      <div className="ft">
        <span>
          {total > links.length ? `Showing the first ${links.length.toLocaleString()} of ${count}. Refine the search to see more.` : count}
          {hidden > 0 && ` · ${hidden} archived hidden`}
        </span>
        <span className="ft-hint">j / k to move · Enter to open</span>
      </div>
    </main>
  )
}
