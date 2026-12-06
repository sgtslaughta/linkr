import { Trash2 } from 'lucide-react'
import type { Group, Id, Settings } from '../model/types'
import { GroupList } from './GroupList'
import { NavSection } from './NavSection'
import { SmartList } from './SmartList'
import { TagList } from './TagList'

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
  /** search links for the group find text (nothing matched) */
  onSearch(q: string): void
  trashCount: number
  trashActive: boolean
  onTrash(): void
  /** the smart collection being shown, if any */
  smartId: string | null
  onSmart(s: { id: string; query: string }): void
}

export function GroupTree({ groups, settings, tagCounts, groupId, tag, open, hidden, onGroup, onTag, onMove, onSearch, trashCount, trashActive, onTrash, smartId, onSmart }: Props) {
  return (
    <nav id="nav" className={`nav${open ? ' open' : ''}`} aria-label="Library" hidden={hidden}>
      <GroupList groups={groups} groupId={tag ? null : groupId} onGroup={onGroup} onMove={onMove} onSearch={onSearch} />
      {tagCounts.length > 0 && (
        <NavSection id="nav-tags" title="Tags" count={tagCounts.length}>
          <TagList tagCounts={tagCounts} settings={settings} tag={tag} onTag={onTag} labelId="nav-tags-label" />
        </NavSection>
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
