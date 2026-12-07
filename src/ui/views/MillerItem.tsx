import type { KeyboardEvent, MouseEvent } from 'react'
import { Check, ChevronRight, Folder, GripVertical } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Group, Id, Link } from '../../model/types'
import { isSafeUrl } from '../../model/url'
import { useLibrary } from '../../store/library'
import { Glyph } from '../../icons/Glyph'
import { useIconPx, useResolvedTheme } from '../../theme/useTheme'
import { formatCount, groupCounts } from '../../text/count'
import { copyId, GROUP } from '../Dnd'
import { useSelected } from '../selection/SelectBox'
import { LinkGlyph } from '../slots/LinkGlyph'
import { readOnlyWhy } from '../useExternalDrop'
import { readOnlyGrip } from './grip'
import { useRowPointer, type RowMenuAt } from './rowPointer'
import { Tooltip } from '../tooltip/Tooltip'

export const UNSAFE = 'Linkr only opens http, https, ftp, mailto and file links'
const GROUP_HINT = 'Drag onto a group to nest it, onto a sibling to reorder · Space picks up'

/** What every row gets from its column: roving focus and the column's keys. */
export interface Roving {
  'data-oid': Id
  tabIndex: number
  onKeyDown(e: KeyboardEvent<HTMLElement>): void
}

/** A group row: a click chooses it; it drags like a nav group (Space picks it up) and takes drops. */
export function MillerGroup({ g, selected, roving, onClick }: { g: Group; selected: boolean; roving: Roving; onClick(): void }) {
  const ro = useLibrary((s) => s.readOnly)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver, active } = useSortable({ id: copyId(GROUP + g.id, 'miller'), disabled: ro })
  const drop = isOver && !isDragging && active !== null
  const counts = groupCounts(g)
  const icon = useIconPx(16)
  const ground = useResolvedTheme().tokens.bg
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
      {...roving}
      // the column's keys first; Space (unused there) then reaches dnd-kit
      onKeyDown={(e) => (roving.onKeyDown(e), listeners?.onKeyDown?.(e))}
      role="row"
      className={`miller-item${drop ? ' drop' : ''}${isDragging ? ' dragging' : ''}`}
      aria-selected={selected}
      aria-describedby={ro ? undefined : attributes['aria-describedby']}
      title={ro ? undefined : GROUP_HINT}
      onClick={onClick}
    >
      {/* like the sidebar row (P3-047): its icon, name and own-link count */}
      <div role="gridcell" className="row-cell">
        <Glyph value={g.icon ?? ''} size={icon} ground={ground} fallback={<Folder size={icon} strokeWidth={1.5} aria-hidden />} />
        <span className="miller-t">{g.name}</span>
        <span className="miller-n" aria-hidden data-zero={!counts.direct || undefined}>{formatCount(counts.direct)}</span>
        <ChevronRight size={14} aria-hidden />
      </div>
    </div>
  )
}

interface LinkProps {
  l: Link
  /** its group is sorted: no reorder drops */
  sorted?: boolean
  /** the detail pane's link (the cursor) */
  current: boolean
  roving: Roving
  onSelect(id: Id): void
  onOpen(l: Link): void
  onMenu?: RowMenuAt
}

/**
 * A link row: a click selects it, a double click or Enter opens it; Ctrl/Cmd+click and Shift+click
 * multi-select. It drags (with the selection, when part of one) by the row or its grip onto a group,
 * a link (its place) or a nav group.
 */
export function MillerLink({ l, sorted = false, current, roving, onSelect, onOpen, onMenu }: LinkProps) {
  const ro = useLibrary((s) => s.readOnly)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: l.id, disabled: { draggable: ro, droppable: ro || sorted } })
  const select = () => onSelect(l.id)
  const rp = useRowPointer(l, select, onMenu)
  const sel = useSelected(l.id)
  const safe = isSafeUrl(l.url)
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
      {...rp.row}
      {...roving}
      onMouseDown={(e: MouseEvent) => (listeners?.onMouseDown?.(e), rp.row.onMouseDown(e))}
      // the grip's Space reaches dnd-kit; the row's own keys are the column's
      onKeyDown={(e) => (listeners?.onKeyDown?.(e), e.target === e.currentTarget && roving.onKeyDown(e))}
      onDoubleClick={() => onOpen(l)}
      role="row"
      className={`miller-item miller-link${safe ? '' : ' miller-bad'}${isDragging ? ' dragging' : ''}`}
      aria-selected={sel.any ? sel.on : current}
      data-cur={sel.any && current ? '' : undefined}
      aria-disabled={safe ? undefined : true}
      title={safe ? l.url : UNSAFE}
    >
      {/* one cell: a grid row may hold the grip button, an option may not (layout ignores it) */}
      <div role="gridcell" className="row-cell">
        {sel.on ? <Check className="miller-check" size={16} strokeWidth={2} aria-hidden /> : <LinkGlyph link={l} size={16} />}
        <span className="miller-t">{l.title}</span>
        <Tooltip label={ro ? readOnlyWhy() : 'Drag to reorder or move; Space picks up with the keyboard'}>
        <button
          ref={setActivatorNodeRef}
          type="button"
          {...attributes}
          {...(ro ? readOnlyGrip : {})}
          tabIndex={current ? 0 : -1}
          className="btn icon grip"
          aria-label={`Drag ${l.title}`}
          onClick={(e) => (e.stopPropagation(), select())}
        >
          <GripVertical size={14} strokeWidth={1.5} aria-hidden />
        </button>
        </Tooltip>
      </div>
    </div>
  )
}
