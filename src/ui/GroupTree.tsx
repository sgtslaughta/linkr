import type { CSSProperties } from 'react'
import { Folder, Pin } from 'lucide-react'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Group, Id, Settings } from '../model/types'
import { useLibrary } from '../store/library'
import { GROUP } from './Dnd'

interface Props {
  groups: Group[]
  settings: Settings
  tagCounts: [string, number][]
  groupId: Id | null
  tag: string | null
  open: boolean
  onGroup(id: Id): void
  onTag(tag: string): void
}

const live = (g: Group) => g.links.filter((l) => !l.archived).length

type BranchProps = { groups: Group[]; depth: number; groupId: Id | null; onGroup(id: Id): void }

function Item({ g, depth, groupId, onGroup }: Omit<BranchProps, 'groups'> & { g: Group }) {
  const readOnly = useLibrary((s) => s.readOnly)
  const { attributes, listeners, setNodeRef, isDragging, isOver, active } = useSortable({ id: GROUP + g.id, disabled: readOnly })
  const Icon = g.name === 'Pinned' && depth === 0 ? Pin : Folder
  const drop = isOver && !isDragging && active !== null
  return (
    <li>
      <button
        ref={setNodeRef}
        {...(readOnly ? {} : attributes)}
        {...listeners}
        className={`nav-item${drop ? ' drop' : ''}${isDragging ? ' dragging' : ''}`}
        style={{ '--depth': depth } as CSSProperties}
        aria-current={g.id === groupId}
        aria-label={`${g.name}, ${live(g)} links`}
        title={readOnly ? undefined : 'Drag onto a sibling to reorder, onto another group to nest it · Space picks up with the keyboard'}
        onClick={() => onGroup(g.id)}
      >
        <Icon size={16} strokeWidth={1.5} aria-hidden />
        <span className="name">{g.name}</span>
        <span className="count">{live(g)}</span>
      </button>
      {g.groups.length > 0 && <Branch groups={g.groups} depth={depth + 1} groupId={groupId} onGroup={onGroup} />}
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

export function GroupTree({ groups, settings, tagCounts, groupId, tag, open, onGroup, onTag }: Props) {
  return (
    <nav id="nav" className={`nav${open ? ' open' : ''}`} aria-label="Library">
      <Branch groups={groups} depth={0} groupId={tag ? null : groupId} onGroup={onGroup} />
      {tagCounts.length > 0 && (
        <>
          <span className="cap">Tags</span>
          <ul>
            {tagCounts.map(([t, n]) => (
              <li key={t}>
                <button className="nav-item" aria-pressed={t === tag} aria-label={`Tag ${t}, ${n} links`} onClick={() => onTag(t)}>
                  <i className="swatch" style={{ width: 12, height: 6, background: settings.tags[t]?.color }} aria-hidden />
                  <span className="name">{t}</span>
                  <span className="count">{n}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </nav>
  )
}
