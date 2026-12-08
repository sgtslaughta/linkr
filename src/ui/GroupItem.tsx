import type { CSSProperties } from 'react'
import { ChevronRight, Folder, FolderInput } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { Glyph } from '../icons/Glyph'
import type { Id } from '../model/types'
import { useLibrary } from '../store/library'
import { useIconPx, useResolvedTheme } from '../theme/useTheme'
import { GROUP } from './Dnd'
import type { TreeRow } from './groupFilter'
import { openDroppedFile, useExternalDrop } from './useExternalDrop'
import { Tooltip } from './tooltip/Tooltip'
import { countLine, formatCount, groupCounts } from '../text/count'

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
  const icon = useIconPx(16)
  const { attributes, listeners, setNodeRef, isDragging, isOver, active } = useSortable({ id: GROUP + g.id, disabled: readOnly })
  const drop = isOver && !isDragging && active !== null
  const ext = useExternalDrop(g.id, openDroppedFile)
  // R1: one number per meaning, the group's own links (open or shut); the branch total is in the tooltip and name
  const counts = groupCounts(g)
  const line = countLine(counts)
  const subs = r.kids ? ` · ${r.kids} ${r.kids === 1 ? 'subgroup' : 'subgroups'}` : ''
  return (
    <li role="none">
      <div className="nav-row">
        <Tooltip label={`${r.path}${subs}\n${line}${readOnly ? '' : `\n${DRAG_HINT}`}`} hoverOnly>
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
            aria-label={`${g.name}, ${line}`}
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
            <Glyph value={g.icon ?? ''} size={icon} ground={navGround} fallback={<Folder size={icon} strokeWidth={1.5} aria-hidden />} />
            <span className="name"><Name r={r} /></span>
            {hasSel && <i className="nav-sel-dot" aria-hidden />}
            <span className="count" data-zero={!counts.direct || undefined}>{formatCount(counts.direct)}</span>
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
