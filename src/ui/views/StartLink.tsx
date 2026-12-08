import type { KeyboardEvent, MouseEvent } from 'react'
import { Check } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Id, Link } from '../../model/types'
import { isSafeUrl } from '../../model/url'
import { useLibrary } from '../../store/library'
import { copyId, justDragged } from '../Dnd'
import { toast } from '../kit/toast'
import { useSelected } from '../selection/SelectBox'
import { LinkGlyph } from '../slots/LinkGlyph'
import { useRowPointer, type RowMenuAt } from './rowPointer'
import { Tooltip } from '../tooltip/Tooltip'

export const UNSAFE = 'Linkr only opens http, https, ftp, mailto and file links'
const DRAG_HINT = 'Drag the row onto a column or a group to move it · Space on the name picks it up'

interface Props {
  l: Link
  /** the Pinned column's copy: draggable out, never a drop target (pins have no order of their own) */
  pinned: boolean
  /** its group is sorted: dragging out works, dropping on it to reorder does not */
  sorted?: boolean
  /** the j/k cursor (the detail pane's link) */
  current: boolean
  onSelect(id: Id): void
  onMenu?: RowMenuAt
}

/**
 * One Start link, split like a card: the name is a real link (a click or Enter opens it in a new tab,
 * Ctrl/Shift+click are the browser's); a click elsewhere on the row selects it for the detail pane,
 * Ctrl/Cmd+click toggles it in the multi-selection, Shift+click selects the range, a touch long-press
 * starts selecting. Editable libraries drag the row (with the selection, when it is part of one) onto
 * another column, a link, or a nav group; Space on the focused name picks it up.
 */
export function StartLink({ l, pinned, sorted = false, current, onSelect, onMenu }: Props) {
  const ro = useLibrary((s) => s.readOnly)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: pinned ? copyId(l.id, 'pin') : l.id,
    disabled: { draggable: ro, droppable: ro || pinned || sorted },
  })
  const safe = isSafeUrl(l.url)
  const sel = useSelected(l.id)
  const rp = useRowPointer(l, () => onSelect(l.id), onMenu)
  const name = {
    ref: setActivatorNodeRef,
    className: 'start-t',
    'aria-current': current ? ('true' as const) : undefined,
    'aria-describedby': ro ? undefined : attributes['aria-describedby'],
    'aria-description': sel.on ? 'selected' : undefined,
    // dnd-kit owns the drag: a native link drag would swallow its mouse moves
    draggable: ro ? undefined : false,
  }
  const open = (e: MouseEvent) => {
    // dropped back on itself: not a click
    if (justDragged()) return void (e.preventDefault(), e.stopPropagation())
    if (safe) return rp.title.onClick(e)
    e.stopPropagation()
    onSelect(l.id)
    toast(UNSAFE)
  }
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
      {...rp.row}
      onMouseDown={(e) => (listeners?.onMouseDown?.(e), rp.row.onMouseDown(e))}
      className={`start-link${safe ? '' : ' start-bad'}${isDragging ? ' dragging' : ''}`}
      title={ro ? undefined : DRAG_HINT}
      data-cur={current || undefined}
      data-sel={sel.on || undefined}
    >
      {sel.on ? <Check className="start-check" size={18} strokeWidth={2} aria-hidden /> : <LinkGlyph link={l} size={18} />}
      {safe ? (
        <Tooltip label={`Open ${l.title} in a new tab`}>
          <a {...name} href={l.url} target="_blank" rel="noopener noreferrer" onClick={open}>
            {l.title}
          </a>
        </Tooltip>
      ) : (
        <Tooltip label={UNSAFE}>
          <a
            {...name}
            role="link"
            tabIndex={0}
            aria-disabled="true"
            onClick={open}
            onKeyDown={(e: KeyboardEvent) => e.key === 'Enter' && toast(UNSAFE)}
          >
            {l.title}
          </a>
        </Tooltip>
      )}
    </li>
  )
}
