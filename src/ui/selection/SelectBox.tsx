import { useLayoutEffect, useRef, type MouseEvent } from 'react'
import { comboText, modName } from '../../help/tips'
import type { Id, Link } from '../../model/types'
import { selection, useSelection } from './store'
import { Tooltip } from '../tooltip/Tooltip'

const noop = () => {}

/** Is `id` in the multi-selection, and is anything selected: one Set lookup per row, re-rendering only the rows that change. */
export function useSelected(id: Id) {
  const on = useSelection((s) => s.ids.has(id))
  const any = useSelection((s) => s.ids.size > 0)
  return { on, any }
}

/**
 * A row's or card's checkbox: a click toggles the link (Shift+click: the range from the anchor) and moves
 * the cursor to it, never selecting the row alone or opening it. Not a Tab stop: the list keeps focus (Space toggles).
 */
export function SelectBox({ l, on, onCursor, className = 'sel-box' }: { l: Link; on: boolean; onCursor(): void; className?: string }) {
  const click = (e: MouseEvent) => {
    e.stopPropagation()
    if (e.shiftKey) selection.range(l.id)
    else selection.toggle(l.id, null)
    onCursor()
  }
  return (
    <Tooltip label={on ? `Deselect (${modName()}+click, Space)` : `Select (${modName()}+click, Space) · Shift+click selects a range`}>
      <label className={className} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.shiftKey && e.preventDefault()}>
        <input type="checkbox" tabIndex={-1} checked={on} onChange={noop} onClick={click} aria-label={`Select ${l.title}`} />
      </label>
    </Tooltip>
  )
}

/** The table's header checkbox: every row the filters show; indeterminate when only some are selected. */
export function HeaderCheck({ rows }: { rows: Link[] }) {
  const n = useSelection((s) => (s.ids.size ? rows.reduce((k, l) => k + (s.ids.has(l.id) ? 1 : 0), 0) : 0))
  const all = rows.length > 0 && n === rows.length
  const box = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (box.current) box.current.indeterminate = n > 0 && !all
  }, [n, all])
  const ids = () => rows.map((l) => l.id)
  return (
    <Tooltip label={all ? 'Deselect every row shown' : `Select every row the filters show (${comboText('mod+a')})`}>
      <label className="sel-box">
        <input ref={box} type="checkbox" checked={all} disabled={!rows.length} onChange={() => (all ? selection.removeAll(ids()) : selection.addAll(ids()))} aria-label="Select all rows" />
      </label>
    </Tooltip>
  )
}

