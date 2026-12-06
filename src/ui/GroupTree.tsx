import type { CSSProperties } from 'react'
import { Folder, FolderInput, Pin, Trash2 } from 'lucide-react'
import { Glyph } from '../icons/Glyph'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Group, Id, Settings } from '../model/types'
import { useLibrary } from '../store/library'
import { GROUP } from './Dnd'
import { useLongPress } from './longPress'
import { SmartList } from './SmartList'
import { openDroppedFile, useExternalDrop } from './useExternalDrop'

interface Props {
  groups: Group[]
  settings: Settings
  tagCounts: [string, number][]
  groupId: Id | null
  tag: string | null
  open: boolean
  /** sidebar hidden / floating and closed: out of the page until the toggle opens it */
  hidden?: boolean
  onGroup(id: Id): void
  onTag(tag: string): void
  /** open Move to for a group; undefined when read-only */
  onMove?: (id: Id) => void
  trashCount: number
  trashActive: boolean
  onTrash(): void
  /** the smart collection being shown, if any */
  smartId: string | null
  onSmart(s: { id: string; query: string }): void
}

const live = (g: Group) => g.links.filter((l) => !l.archived).length

type BranchProps = { groups: Group[]; depth: number; groupId: Id | null; onGroup(id: Id): void; onMove?: (id: Id) => void }

function Item({ g, depth, groupId, onGroup, onMove }: Omit<BranchProps, 'groups'> & { g: Group }) {
  const readOnly = useLibrary((s) => s.readOnly)
  const { attributes, listeners, setNodeRef, isDragging, isOver, active } = useSortable({ id: GROUP + g.id, disabled: readOnly })
  const Icon = g.name === 'Pinned' && depth === 0 ? Pin : Folder
  const drop = isOver && !isDragging && active !== null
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
          data-group-id={g.id}
          className={`nav-item${drop ? ' drop' : ''}${ext.isOver ? ' drop-ext' : ''}${isDragging ? ' dragging' : ''}`}
          style={{ '--depth': depth } as CSSProperties}
          aria-current={g.id === groupId}
          aria-label={`${g.name}, ${live(g)} links`}
          title={readOnly ? undefined : 'Drag onto a group to nest it, onto a sibling to reorder · Space picks up, m moves'}
          onClick={() => onGroup(g.id)}
        >
          <Glyph value={g.icon ?? ''} size={16} fallback={<Icon size={16} strokeWidth={1.5} aria-hidden />} />
          <span className="name">{g.name}</span>
          <span className="count">{live(g)}</span>
        </button>
        {onMove && (
          <button className="btn icon nav-move" tabIndex={-1} aria-label={`Move group ${g.name}…`} title="Move group (m)" onClick={() => onMove(g.id)}>
            <FolderInput size={14} strokeWidth={1.5} aria-hidden />
          </button>
        )}
      </div>
      {g.groups.length > 0 && <Branch groups={g.groups} depth={depth + 1} groupId={groupId} onGroup={onGroup} onMove={onMove} />}
    </li>
  )
}

function Branch({ groups, ...rest }: BranchProps) {
  return (
    <ul>
      <SortableContext items={groups.map((g) => GROUP + g.id)} strategy={verticalListSortingStrategy}>
        {groups.map((g) => <Item key={g.id} g={g} {...rest} />)}
      </SortableContext>
    </ul>
  )
}

export function GroupTree({ groups, settings, tagCounts, groupId, tag, open, hidden, onGroup, onTag, onMove, trashCount, trashActive, onTrash, smartId, onSmart }: Props) {
  return (
    <nav id="nav" className={`nav${open ? ' open' : ''}`} aria-label="Library" hidden={hidden}>
      <Branch groups={groups} depth={0} groupId={tag ? null : groupId} onGroup={onGroup} onMove={onMove} />
      {tagCounts.length > 0 && (
        <>
          <span className="cap">Tags</span>
          <ul>
            {tagCounts.map(([t, n]) => (
              <li key={t}>
                <button className="nav-item" aria-pressed={t === tag} aria-label={`Tag ${t}, ${n} links`} title={`Search tag:${t}`} onClick={() => onTag(t)}>
                  <i className="swatch" style={{ width: 12, height: 6, background: settings.tags[t]?.color }} aria-hidden />
                  <span className="name">{t}</span>
                  <span className="count">{n}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <SmartList activeId={smartId} onRun={onSmart} />
      <ul className="nav-end">
        <li>
          <button
            className="nav-item"
            aria-pressed={trashActive}
            aria-label={`Trash, ${trashCount.toLocaleString()} ${trashCount === 1 ? 'item' : 'items'}`}
            title="Deleted items, kept for 30 days"
            onClick={onTrash}
          >
            <Trash2 size={16} strokeWidth={1.5} aria-hidden />
            <span className="name">Trash</span>
            <span className="count">{trashCount.toLocaleString()}</span>
          </button>
        </li>
      </ul>
    </nav>
  )
}
