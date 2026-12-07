import { useState } from 'react'
import { Library, Trash2 } from 'lucide-react'
import { useLibrary } from '../store/library'
import { Confirm } from './kit/Confirm'
import { trashMenu, type GroupActions } from './navMenu'
import { allItems } from './trashFormat'
import { useNavMenu } from './useNavMenu'
import { useTrashActions } from './useTrashActions'
import type { Group, Id, Settings } from '../model/types'
import { GroupList } from './GroupList'
import { NavSection } from './NavSection'
import { SmartList } from './SmartList'
import { TagList } from './TagList'
import { Tooltip } from './tooltip/Tooltip'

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
  /** the nav rows' context menu actions (the group edits undefined when read-only) */
  actions: GroupActions
  /** show the whole library: a root row above the groups (P3-046); no row without it */
  onLibrary?: () => void
  /** the whole library is shown (no group, tag, search, smart collection or Trash): the root row is current */
  libraryActive?: boolean
}

export function GroupTree({ groups, settings, tagCounts, groupId, tag, open, hidden, onGroup, onTag, onMove, onSearch, trashCount, trashActive, onTrash, smartId, onSmart, actions, onLibrary, libraryActive = false }: Props) {
  const readOnly = useLibrary((s) => s.readOnly)
  const [askEmpty, setAskEmpty] = useState(false)
  const act = useTrashActions()
  const menu = useNavMenu(() => {
    const items = trashMenu({ count: trashCount, empty: readOnly ? undefined : () => setAskEmpty(true) })
    return items.length ? { label: 'Trash', items } : null
  })
  return (
    <nav id="nav" data-tour="nav" className={`nav${open ? ' open' : ''}`} aria-label="Library" hidden={hidden}>
      {onLibrary && (
        <ul className="nav-root">
          <li>
            <Tooltip label="Every group at a glance" hoverOnly>
              <button className="nav-item" aria-current={libraryActive || undefined} onClick={onLibrary}>
                <Library size={16} strokeWidth={1.5} aria-hidden />
                <span className="name">Library</span>
              </button>
            </Tooltip>
          </li>
        </ul>
      )}
      <GroupList groups={groups} groupId={tag ? null : groupId} onGroup={onGroup} onMove={onMove} menuActions={actions} onSearch={onSearch} />
      <NavSection id="nav-tags" title="Tags" count={tagCounts.length}>
        <TagList tagCounts={tagCounts} settings={settings} tag={tag} onTag={onTag} onOpenUrls={actions.openUrls} labelId="nav-tags-label" />
      </NavSection>
      <SmartList activeId={smartId} onRun={onSmart} onOpenUrls={actions.openUrls} />
      <ul className="nav-end" {...menu.handlers}>
        <li>
          <Tooltip label="Deleted items, kept for 30 days" hoverOnly>
            <button
              className="nav-item"
              aria-pressed={trashActive}
              aria-label={`Trash, ${trashCount.toLocaleString()} ${trashCount === 1 ? 'item' : 'items'}`}
              onClick={onTrash}
            >
              <Trash2 size={16} strokeWidth={1.5} aria-hidden />
              <span className="name">Trash</span>
              <span className="count" data-zero={!trashCount || undefined}>{trashCount.toLocaleString()}</span>
            </button>
          </Tooltip>
        </li>
      </ul>
      {menu.el}
      {askEmpty && (
        <Confirm
          title="Empty Trash"
          message={`Delete all ${allItems(useLibrary.getState().collection.trash)} forever? This can't be undone.`}
          confirm="Empty Trash"
          confirmTitle="Remove every item in Trash for good"
          danger
          onConfirm={act.empty}
          onClose={() => setAskEmpty(false)}
        />
      )}
    </nav>
  )
}
