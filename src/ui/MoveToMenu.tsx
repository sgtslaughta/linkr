import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Trash2, X } from 'lucide-react'
import { useLibrary } from '../store/library'
import { findGroup, findLink, parentOf } from '../model/tree'
import type { Group, Id } from '../model/types'
import { moveItem } from './Dnd'

type Target = { id: Id | null; path: string }

function targets(groups: Group[], skip: Id, prefix = ''): Target[] {
  return groups
    .filter((g) => g.id !== skip) // a group can't go inside itself or its children
    .flatMap((g) => [{ id: g.id, path: prefix + g.name }, ...targets(g.groups, skip, `${prefix}${g.name} / `)])
}

/** Searchable "Move to…" dialog: type to filter, arrows pick, Enter moves, Esc closes. */
/** `onTrash` offers Move to Trash too: on touch this menu (long-press) is the only way to delete. */
export function MoveToMenu({ itemId, onClose, onTrash }: { itemId: Id; onClose(): void; onTrash?: () => void }) {
  const c = useLibrary((s) => s.collection)
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  const group = findGroup(c, itemId)
  const name = group?.name ?? findLink(c, itemId)?.link.title ?? ''
  const here = group ? (parentOf(c, itemId)?.id ?? null) : findLink(c, itemId)?.group.id
  const all = useMemo(() => [...(group ? [{ id: null, path: 'Top level' }] : []), ...targets(c.groups, itemId)], [c, group, itemId])
  const shown = all.filter((t) => t.path.toLowerCase().includes(query.trim().toLowerCase()))
  const cur = Math.min(active, shown.length - 1)

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    input.current?.focus()
    // after the shell drops `inert`
    return () => void setTimeout(() => back?.isConnected && back.focus())
  }, [])
  // braces: newer browsers return a Promise from scrollIntoView, which React would take as cleanup
  useEffect(() => {
    document.getElementById(`${id}-${cur}`)?.scrollIntoView?.({ block: 'nearest' })
  }, [id, cur])

  const choose = (t?: Target) => {
    if (!t) return
    if (t.id !== here) moveItem(itemId, t.id)
    onClose()
  }
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step) setActive((cur + step + shown.length) % Math.max(shown.length, 1))
    else if (e.key === 'Home' || e.key === 'End') setActive(e.key === 'Home' ? 0 : shown.length - 1)
    else if (e.key === 'Enter') choose(shown[cur])
    else if (e.key === 'Escape') onClose()
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <div className="dlg-scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg move" role="dialog" aria-modal="true" aria-labelledby={`${id}-h`} onKeyDown={onKey}>
        <div className="move-h">
          <h2 id={`${id}-h`}>Move {name} to…</h2>
          <button type="button" className="btn icon" onClick={onClose} aria-label="Close" title="Close (Esc)">
            <X size={16} strokeWidth={1.5} aria-hidden />
          </button>
        </div>
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label="Find a group"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={shown.length ? `${id}-${cur}` : undefined}
          placeholder="Find a group"
          title="Type to filter · ↑ ↓ to pick · Enter to move · Esc to close"
          autoComplete="off"
          value={query}
          onChange={(e) => (setQuery(e.target.value), setActive(0))}
        />
        <ul id={`${id}-list`} role="listbox" aria-label="Groups" className="move-list">
          {shown.map((t, i) => (
            <li
              key={t.id ?? 'top'}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === cur}
              title={t.id === here ? `${t.path} (current)` : `Move to ${t.path}`}
              onMouseMove={() => setActive(i)}
              onClick={() => choose(t)}
            >
              <span>{t.path}</span>
              {t.id === here && <small>current</small>}
            </li>
          ))}
        </ul>
        {shown.length === 0 && <p className="move-empty" role="status">No groups match</p>}
        {onTrash && (
          <div className="move-f">
            <button type="button" className="btn" onClick={onTrash} title={`Move ${group ? 'this group and its links' : 'this link'} to Trash for 30 days (Delete)`}>
              <Trash2 size={16} strokeWidth={1.5} aria-hidden />
              Move to Trash
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
