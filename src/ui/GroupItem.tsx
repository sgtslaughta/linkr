import type { CSSProperties } from 'react'
import { ChevronRight, Folder, FolderInput, Pin } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { Glyph } from '../icons/Glyph'
import type { Group, Id } from '../model/types'
import { useLibrary } from '../store/library'
import { useResolvedTheme } from '../theme/useTheme'
import { GROUP } from './Dnd'
import type { TreeRow } from './groupFilter'
import { openDroppedFile, useExternalDrop } from './useExternalDrop'
import { Tooltip } from './tooltip/Tooltip'
import { plural } from '../text/plural'

const live = (g: Group) => g.links.filter((l) => !l.archived).length
const DRAG_HINT = 'Drag onto a group to nest it, onto a sibling to reorder · Space picks up, m moves'
/**
 * A match further in than this starts the name at "…" plus a little context, so the highlight survives the
 * row's truncation (the narrow rail fits ~15 characters; the full path is in the tooltip).
 */
const LEAD = 12

function Name({ r }: { r: TreeRow }) {
  if (!r.hit) return r.name
  const [a, b] = r.hit
  const head = a > LEAD ? `…${r.name.slice(a - 4, a)}` : r.name.slice(0, a)
  return <>{head}<mark>{r.name.slice(a, b)}</mark>{r.name.slice(b)}</>
}

type Props = {
  r: TreeRow
  current: boolean
  tabIndex: number
  onFocus(): void
  /** collapsed, with the shown group somewhere inside */
  hasSel?: boolean
  onGroup(id: Id): void
  onMove?: (id: Id) => void
  /** open or shut the branch (undefined while a filter holds it open) */
  onOpen?: (open: boolean) => void
}

/** One group: an ARIA treeitem in a flat list (level / position / expanded), draggable, a drop target. */
export function GroupItem({ r, current, tabIndex, onFocus, hasSel, onGroup, onMove, onOpen }: Props) {
  const { g, depth } = r
  const readOnly = useLibrary((s) => s.readOnly)
  const navGround = useResolvedTheme().tokens.nav
  const { attributes, listeners, setNodeRef, isDragging, isOver, active } = useSortable({ id: GROUP + g.id, disabled: readOnly })
  const Icon = g.name === 'Pinned' && depth === 0 ? Pin : Folder
  const drop = isOver && !isDragging && active !== null
  const ext = useExternalDrop(g.id, openDroppedFile)
  // shut: the count covers the whole branch
  const n = r.open === false ? r.deep : live(g)
  const subs = r.kids ? ` · ${r.kids} ${r.kids === 1 ? 'subgroup' : 'subgroups'}` : ''
  return (
    <li role="none">
      <div className="nav-row">
        <Tooltip label={`${r.path}${subs}${readOnly ? '' : `\n${DRAG_HINT}`}`} hoverOnly>
          <button
            ref={setNodeRef}
            {...(readOnly ? {} : attributes)}
            {...listeners}
            {...ext.handlers}
            role="treeitem"
            aria-roledescription={undefined}
            aria-level={depth + 1}
            aria-setsize={r.setsize}
            aria-posinset={r.posinset}
            aria-expanded={r.open}
            aria-description={hasSel ? 'contains selected group' : undefined}
            tabIndex={tabIndex}
            onFocus={onFocus}
            data-group-id={g.id}
            className={`nav-item${r.match ? '' : ' ctx'}${hasSel ? ' has-sel' : ''}${drop ? ' drop' : ''}${ext.isOver ? ' drop-ext' : ''}${isDragging ? ' dragging' : ''}`}
            style={{ '--depth': depth } as CSSProperties}
            aria-current={current}
            aria-label={`${g.name}, ${plural(n, 'link')}`}
            onClick={() => onGroup(g.id)}
          >
            {r.open !== undefined && (
              // pointer only (the arrows are the keyboard way), so not a nested control
              <span
                className="nav-chev"
                aria-hidden
                onClick={(e) => {
                  e.stopPropagation()
                  onOpen?.(!r.open)
                }}
              >
                <ChevronRight size={14} strokeWidth={2} />
              </span>
            )}
            <Glyph value={g.icon ?? ''} size={16} ground={navGround} fallback={<Icon size={16} strokeWidth={1.5} aria-hidden />} />
            <span className="name"><Name r={r} /></span>
            {hasSel && <i className="nav-sel-dot" aria-hidden />}
            <span className="count">{n.toLocaleString()}</span>
          </button>
        </Tooltip>
        {/* hidden from the tree (it may own only treeitems): m and the row's context menu are the other routes */}
        {onMove && (
          <Tooltip label="Move group (m)">
            <button className="btn icon nav-move" tabIndex={-1} aria-hidden="true" aria-label={`Move group ${g.name}…`} onClick={() => onMove(g.id)}>
              <FolderInput size={14} strokeWidth={1.5} aria-hidden />
            </button>
          </Tooltip>
        )}
      </div>
    </li>
  )
}
