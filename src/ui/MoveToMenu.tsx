import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { ChevronRight, Folder, Library, Trash2 } from 'lucide-react'
import { useLibrary } from '../store/library'
import type { Id } from '../model/types'
import { Dialog } from './kit/Dialog'
import { moveItem } from './Dnd'
import { moveTree, visible, type MoveNode } from './moveTree'
import { bulk } from './selection/bulk'
import { Tooltip } from './tooltip/Tooltip'
import { gate } from './kit/gate'

const matches = (n: MoveNode, q: string) => n.name.toLowerCase().includes(q.trim().toLowerCase())

/**
 * "Move <name> to…" dialog: a search field over a tree of groups (APG tree, selection follows focus).
 * Invalid targets stay visible but disabled, with the reason as their tooltip. Also the keyboard
 * alternative to drag and drop. `onTrash` offers Move to Trash too (on touch, a long-press now starts a selection, whose bulk bar can trash as well).
 * `itemIds`: the selected links of a bulk move, moved in one undo step.
 */
export function MoveToMenu({ itemId, itemIds, onClose, onTrash }: { itemId: Id; itemIds?: Id[]; onClose(): void; onTrash?: () => void }) {
  const c = useLibrary((s) => s.collection)
  const id = useId()
  const tree = useRef<HTMLUListElement>(null)
  const typed = useRef({ s: '', t: 0 })
  const { name, here, nodes } = useMemo(() => moveTree(c, itemId, itemIds), [c, itemId, itemIds])
  const [query, setQuery] = useState('')
  // Open the branch holding the item, so its current place shows
  const [open, setOpen] = useState(() => new Set(nodes.find((n) => n.id === here)?.anc ?? [null]))
  const [active, setAct] = useState<Id | null | undefined>(here)
  // until the user picks a row, the current group is only where the cursor starts: no "Already in this group" yet
  const [picked, setPicked] = useState(false)
  const setActive = (id: Id | null | undefined) => (setPicked(true), setAct(id))

  const shown = useMemo(() => visible(nodes, open, query), [nodes, open, query])
  const [rows] = useState(() => Math.min(shown.length, 12)) // the tree's height at open: filtering never makes the dialog jump
  const i = Math.max(0, shown.findIndex((n) => n.id === active))
  const cur = shown[i] as MoveNode | undefined
  const target = cur && !cur.reason ? cur : undefined
  // what is shown: while searching, a parent is open only if a filtered child is on screen
  const expanded = (n: MoveNode) => (!n.kids ? undefined : query.trim() ? shown.some((s) => s.anc.at(-1) === n.id) : open.has(n.id))
  const domId = (n: MoveNode) => `${id}-${n.id ?? 'top'}`

  // Keep focus on the active row while the tree has it (arrows, typeahead, collapse)
  const curId = cur && domId(cur)
  useEffect(() => {
    if (curId && tree.current?.contains(document.activeElement)) document.getElementById(curId)?.focus()
  }, [curId, query])

  const move = () => {
    if (!target) return
    if (itemIds && itemIds.length > 1) bulk.move(itemIds, target.id!)
    else moveItem(itemId, target.id)
    onClose()
  }
  const toggle = (n: MoveNode, to = !open.has(n.id)) => setOpen((o) => new Set([...o].filter((x) => x !== n.id).concat(to ? [n.id] : [])))
  const search = (v: string) => {
    setQuery(v)
    // cleared: reopen the branch holding the active row, so it stays the one Enter moves to
    if (!v.trim()) return setOpen((o) => new Set([...o, ...(nodes.find((n) => n.id === active)?.anc ?? [])]))
    const hits = visible(nodes, open, v).filter((n) => v.trim() && matches(n, v))
    setActive((hits.find((n) => !n.reason) ?? hits[0] ?? { id: active }).id)
  }
  const typeahead = (key: string) => {
    const now = Date.now()
    const s = (typed.current = { s: now - typed.current.t > 700 ? key : typed.current.s + key, t: now }).s.toLowerCase()
    // a fresh letter starts after the current row; a longer prefix may still match it
    const from = s.length === 1 ? i + 1 : i
    const hit = [...shown.slice(from), ...shown.slice(0, from)].find((n) => n.name.toLowerCase().startsWith(s))
    if (hit) setActive(hit.id)
  }
  const onTreeKey = (e: KeyboardEvent) => {
    if (!cur) return
    const go = (j: number) => setActive(shown[Math.min(Math.max(j, 0), shown.length - 1)].id)
    const isOpen = expanded(cur)
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(shown.length - 1)
    else if (e.key === 'ArrowRight') {
      if (isOpen === false) toggle(cur, true)
      else if (isOpen) go(i + 1)
    } else if (e.key === 'ArrowLeft') {
      if (isOpen && !query.trim()) toggle(cur, false)
      else if (cur.anc.length) setActive(cur.anc.at(-1))
    } else if (e.key === 'Enter') move()
    else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) typeahead(e.key)
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  const onSearchKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' && cur) document.getElementById(domId(cur))?.focus()
    else if (e.key === 'Enter') move()
    else return
    e.preventDefault()
  }

  return (
    <Dialog
      open
      title={`Move ${name} to…`}
      className="move"
      onClose={onClose}
      footer={
        <>
          <Tooltip label="Keep it where it is (Esc)">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
          </Tooltip>
          <Tooltip label={target ? `Move to ${target.name} (Enter)` : 'Pick a group first'}>
            <button type="button" className="btn pri" {...gate(!target, move)} >
              Move
            </button>
          </Tooltip>
        </>
      }
    >
      <Tooltip label="Type to filter, Down for the tree, Enter to move">
        <input
          type="search"
          className="move-q"
          aria-label="Find a group"
          aria-controls={shown.length ? `${id}-tree` : undefined}
          placeholder="Find a group"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={onSearchKey}
        />
      </Tooltip>
      {shown.length > 0 && (
        <ul ref={tree} id={`${id}-tree`} role="tree" aria-label="Groups" className="move-tree" style={{ '--rows': rows } as CSSProperties} onKeyDown={onTreeKey}>
          {shown.map((n) => {
            const Icon = n.id === null ? Library : Folder
            return (
              <li
                key={n.id ?? 'top'}
                id={domId(n)}
                role="treeitem"
                aria-level={n.depth + 1}
                aria-expanded={expanded(n)}
                aria-selected={n === target}
                aria-disabled={n.reason ? true : undefined}
                tabIndex={n === cur ? 0 : -1}
                title={n.reason}
                style={{ '--d': n.depth } as CSSProperties}
                onClick={() => setActive(n.id)}
                onDoubleClick={move}
              >
                <span
                  className="mt-chev"
                  aria-hidden
                  onClick={(e) => n.kids && !query.trim() && (e.stopPropagation(), setActive(n.id), toggle(n))}
                >
                  {n.kids && <ChevronRight size={14} strokeWidth={1.5} />}
                </span>
                <Icon size={16} strokeWidth={1.5} aria-hidden />
                <span className="name">{n.name}</span>
                {n.reason && <small aria-hidden>{n.id === here ? 'Current' : n.id === null ? 'Links need a group' : n.id === itemId ? 'This group' : 'Inside it'}</small>}
              </li>
            )
          })}
        </ul>
      )}
      <p className={shown.length ? 'move-why' : 'move-empty'} role="status">
        {!shown.length ? `No groups match “${query.trim()}”` : target ? `Enter moves it to ${target.name}` : picked ? cur?.reason : 'Pick the group to move it to'}
      </p>
      {onTrash && (
        <div className="move-trash-r">
          <Tooltip label={`Move ${nodes.some((n) => n.id === itemId) ? 'this group and its links' : 'this link'} to Trash for 30 days`}>
            <button type="button" className="btn move-trash" onClick={onTrash}>
              <Trash2 size={16} strokeWidth={1.5} aria-hidden />
              Move to Trash
            </button>
          </Tooltip>
        </div>
      )}
    </Dialog>
  )
}
