import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { collectLinks } from '../../model/tree'
import type { Id } from '../../model/types'
import { useLibrary } from '../../store/library'
import { Dialog } from '../kit/Dialog'
import { tagColor } from '../slots/TagDisplay'
import { plural } from '../../text/plural'
import { formatCount } from '../../text/count'
import { bulk, linksOf, parseTags, tagsIn } from './bulk'
import { Tooltip } from '../tooltip/Tooltip'
import { gate } from '../kit/gate'

/** A tag across the selection: on every link, on none, or on some (left as it is). */
type Mark = 'on' | 'off' | 'mixed'
const ARIA = { on: 'true', off: 'false', mixed: 'mixed' } as const

/** Click order: a mixed tag goes all → none → as it was; the others just flip. */
const next = (m: Mark, start: Mark): Mark => (m === 'on' ? 'off' : m === 'off' && start === 'mixed' ? 'mixed' : 'on')

/**
 * Bulk tag edit: every tag in the library with its swatch and a tri-state checkbox for the selection,
 * a search that also creates tags (comma lists, like the link form), and one Apply: one undo step.
 * Arrows move between tags, Space toggles, Enter applies, Esc cancels (Dialog traps focus).
 */
export function TagsDialog({ ids, onClose }: { ids: Id[]; onClose(): void }) {
  const c = useLibrary((s) => s.collection)
  const links = useMemo(() => linksOf(c, ids), [c, ids])
  const [created, setCreated] = useState<string[]>([])
  const start = useMemo(() => {
    const have = new Map(tagsIn(links))
    const all = tagsIn(c.groups.flatMap((g) => collectLinks(g, true))).map(([t]) => t)
    const m = new Map<string, Mark>(all.map((t) => [t, have.get(t) === links.length ? 'on' : have.get(t) ? 'mixed' : 'off']))
    for (const t of created) if (!m.has(t)) m.set(t, 'off')
    return m
  }, [c, links, created])
  const [marks, setMarks] = useState<Map<string, Mark>>(new Map())
  const mark = (t: string) => marks.get(t) ?? start.get(t)!
  const [q, setQ] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const id = useId()

  const names = [...start.keys()].sort((a, b) => a.localeCompare(b))
  const query = q.trim().toLowerCase()
  const shown = query && !q.includes(',') ? names.filter((t) => t.toLowerCase().includes(query)) : names
  const fresh = parseTags(q).filter((t) => !start.has(t))

  const add = names.filter((t) => mark(t) === 'on' && start.get(t) !== 'on')
  const remove = names.filter((t) => mark(t) === 'off' && start.get(t) !== 'off')
  const touched = links.filter((l) => add.some((t) => !l.tags?.includes(t)) || remove.some((t) => l.tags?.includes(t))).length
  const changed = touched > 0

  const toggle = (t: string) => setMarks((m) => new Map(m).set(t, next(mark(t), start.get(t)!)))
  const create = () => {
    setCreated((cr) => [...cr, ...fresh])
    setMarks((m) => {
      const out = new Map(m)
      for (const t of fresh) out.set(t, 'on')
      return out
    })
    setQ('')
  }
  const apply = () => {
    if (!changed) return
    bulk.setTags(ids, add, remove)
    onClose()
  }
  const onListKey = (e: KeyboardEvent) => {
    const boxes = [...(list.current?.querySelectorAll<HTMLElement>('[role=checkbox]') ?? [])]
    const i = boxes.indexOf(e.target as HTMLElement)
    const go = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: boxes.length - 1 }[e.key]
    if (go !== undefined) boxes[Math.max(0, Math.min(go, boxes.length - 1))]?.focus()
    else if (e.key === ' ' && i >= 0) toggle(boxes[i].dataset.tag!)
    else return
    e.preventDefault()
  }
  const summary = [add.length && `Add ${formatCount(add.length)}`, remove.length && `Remove ${formatCount(remove.length)}`].filter(Boolean).join(' · ')

  return (
    <Dialog
      open
      title={`Tags for ${plural(ids.length, 'link')}`}
      className="tags-dlg"
      onClose={onClose}
      footer={
        <>
          <span className="tags-sum" role="status">{changed ? `${summary} across ${plural(touched, 'link')}` : 'No changes yet'}</span>
          <Tooltip label="Change nothing (Esc)">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
          </Tooltip>
          <Tooltip label={changed ? 'Apply these changes (Enter): one Undo' : 'Tick or untick a tag first'}>
            <button type="button" className="btn pri" {...gate(!changed, apply)} >Apply</button>
          </Tooltip>
        </>
      }
    >
      <div
        className="tags-body"
        onKeyDown={(e) => {
          // Enter applies, except on the create button (it creates) and while typing a new name
          if (e.key !== 'Enter' || (e.target as HTMLElement).matches('button')) return
          e.preventDefault()
          if (e.target instanceof HTMLInputElement && fresh.length) create()
          else apply()
        }}
      >
        <input
          type="search"
          className="tags-q"
          aria-label="Find or create tags"
          aria-controls={`${id}-list`}
          placeholder="Find or create tags (comma separated)"
          autoComplete="off"
          spellCheck={false}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'ArrowDown' && (e.preventDefault(), list.current?.querySelector<HTMLElement>('[role=checkbox]')?.focus())}
        />
        {fresh.length > 0 && (
          <Tooltip label="Add them to the list, ticked for every selected link">
            <button type="button" className="btn tags-new" onClick={create}>
              {`Create ${fresh.length === 1 ? 'tag' : 'tags'} ${fresh.join(', ')}`}
            </button>
          </Tooltip>
        )}
        <div ref={list} id={`${id}-list`} role="group" aria-label="Tags" className="tags-list" onKeyDown={onListKey}>
          {shown.map((t, i) => (
            <div key={t} role="checkbox" aria-checked={ARIA[mark(t)]} tabIndex={i === 0 ? 0 : -1} data-tag={t} className="tags-row" onClick={() => toggle(t)}>
              <span className="tags-box" aria-hidden />
              <i className="tags-sw" style={{ background: tagColor(t, c.settings) }} aria-hidden />
              <span className="tags-n">{t}</span>
            </div>
          ))}
          {!shown.length && !fresh.length && <p className="hint">No tags match “{q.trim()}”.</p>}
        </div>
      </div>
    </Dialog>
  )
}
