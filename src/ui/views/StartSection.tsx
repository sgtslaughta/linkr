import { useEffect, useId, type CSSProperties, type KeyboardEvent } from 'react'
import { ChevronRight } from 'lucide-react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { collectLinks } from '../../model/tree'
import { sortedLinks } from '../../model/sort'
import type { Group, Id } from '../../model/types'
import { contrast } from '../../theme/contrast'
import { useResolvedTheme } from '../../theme/useTheme'
import { useLibrary } from '../../store/library'
import { copyId, GROUP } from '../Dnd'
import type { RowMenuAt } from './rowPointer'
import { isSectionOpen, openForDrag, setSections, useSections } from './startSections'
import { StartLink } from './StartLink'
import { Tooltip } from '../tooltip/Tooltip'
import { plural } from '../../text/plural'

/** A shut section opens after the drag rests on its header this long. */
const HOVER_OPEN_MS = 600
const HEX = /^#[0-9a-f]{6}$/i

/** The rail's colour: the group's own when it is a hex that reads on the ground (3:1), else a neutral token. */
export function railColor(color: unknown, ground: string): string {
  return typeof color === 'string' && HEX.test(color) && contrast(color, ground) >= 3 ? color : 'var(--fg-3)'
}

interface Props {
  g: Group
  /** 1 for a column's own subgroups */
  depth: number
  selectedId: Id | null
  onSelect(id: Id): void
  onMenu?: RowMenuAt
}

/**
 * A subgroup inside a Columns-view column: a header (a button: click, Enter or Space toggles, ←/→ shut and
 * open) with its name and link count, then its links and its own subgroups under a rail in the group's colour.
 * The header is the subgroup's drop target; a drag resting on a shut header opens it until the drag ends.
 */
export function StartSection({ g, depth, selectedId, onSelect, onMenu }: Props) {
  const body = useId()
  const ro = useLibrary((s) => s.readOnly)
  const open = useSections((s) => isSectionOpen(s, g, depth))
  const ground = useResolvedTheme().tokens.bg
  const { setNodeRef, isOver } = useDroppable({ id: copyId(GROUP + g.id, 'start'), disabled: ro })
  useEffect(() => {
    if (!isOver || open) return
    const t = setTimeout(() => openForDrag(g.id), HOVER_OPEN_MS)
    return () => clearTimeout(t)
  }, [isOver, open, g.id])
  const links = sortedLinks(g, false)
  const n = collectLinks(g, true).length
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    setSections([g.id], e.key === 'ArrowRight')
  }
  return (
    <div className="start-sec" style={{ '--depth': depth } as CSSProperties}>
      <Tooltip label={`${open ? 'Hide' : 'Show'} ${g.name} (← →)`}>
        <button
          ref={setNodeRef}
          type="button"
          className={`start-sec-h${isOver ? ' drop' : ''}`}
          aria-expanded={open}
          aria-controls={body}
          aria-label={`${g.name}, ${plural(n, 'link')}`}
          onClick={() => setSections([g.id], !open)}
          onKeyDown={onKey}
        >
          <ChevronRight className="start-sec-chev" size={16} aria-hidden />
          <span className="start-sec-n">{g.name}</span>
          <span className="start-n">{n}</span>
        </button>
      </Tooltip>
      <div id={body} className="start-sec-b" hidden={!open} style={{ '--rail': railColor(g.color, ground) } as CSSProperties}>
        {open && (
          <>
            <ul>
              <SortableContext items={links.map((l) => l.id)} strategy={verticalListSortingStrategy}>
                {links.map((l) => <StartLink key={l.id} l={l} pinned={false} sorted={(g.sort ?? 'manual') !== 'manual'} current={l.id === selectedId} onSelect={onSelect} onMenu={onMenu} />)}
              </SortableContext>
            </ul>
            {g.groups.map((s) => <StartSection key={s.id} g={s} depth={depth + 1} selectedId={selectedId} onSelect={onSelect} onMenu={onMenu} />)}
          </>
        )}
      </div>
    </div>
  )
}
