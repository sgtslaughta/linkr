import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import type { Settings } from '../model/types'
import { tagRows } from './tagRows'

/** above this many tags the section gets a filter field */
const FIND_FROM = 8

interface Props {
  tagCounts: [string, number][]
  settings: Settings
  /** the tag being shown, if any */
  tag: string | null
  onTag(tag: string): void
  /** id of the section label that names the list */
  labelId: string
}

type ButtonProps = { t: string; n: number; label: string; depth: number; settings: Settings; active: boolean; onTag(t: string): void; tabIndex?: number; onFocus?: () => void }

function TagButton({ t, n, label, depth, settings, active, onTag, tabIndex, onFocus }: ButtonProps) {
  return (
    <button className="nav-item" tabIndex={tabIndex} onFocus={onFocus} style={{ '--depth': depth } as CSSProperties} aria-pressed={active} aria-label={`Tag ${t}, ${n} links`} title={`Search tag:${t}`} onClick={() => onTag(t)}>
      <i className="swatch" style={{ width: 12, height: 6, background: settings.tags[t]?.color }} aria-hidden />
      <span className="name">{label}</span>
      <span className="count">{n}</span>
    </button>
  )
}

/** The nav's Tags section body: filter field, pinned active tag, and a capped scrolling list. */
export function TagList({ tagCounts, settings, tag, onTag, labelId }: Props) {
  const [q, setQ] = useState('')
  const rows = useMemo(() => tagRows(tagCounts, q), [tagCounts, q])
  const field = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  // roving tabindex: the list is one Tab stop (the last focused tag, else the active one, else the first)
  const [cur, setCur] = useState<string | null>(null)
  const stop = [cur, tag].find((t) => t && rows.some((r) => r.tag === t)) ?? rows[0]?.tag
  const pinned = tag && !rows.some((r) => r.tag === tag) ? tagCounts.find(([t]) => t === tag) : undefined

  // bring the active tag into view inside the capped list (not the page)
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    const box = el?.closest<HTMLElement>('.nav-scroll')
    if (el && box && (el.offsetTop < box.scrollTop || el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight))
      box.scrollTo?.(0, el.offsetTop - box.clientHeight / 2)
  }, [tag])
  // a new filter starts at the top of its results
  useEffect(() => {
    list.current?.parentElement?.scrollTo?.(0, 0)
  }, [q])

  const items = () => [...(list.current?.querySelectorAll<HTMLElement>('.nav-item') ?? [])]
  const onFieldKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') items()[0]?.focus()
    else if (e.key === 'Escape' && q) setQ('')
    else return
    e.preventDefault()
  }
  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const all = items()
    const i = all.indexOf(e.target as HTMLElement)
    if (i < 0) return
    let next: HTMLElement | null | undefined
    if (e.key === 'ArrowDown') next = all[i + 1]
    else if (e.key === 'ArrowUp') next = i === 0 ? field.current : all[i - 1]
    else if (e.key === 'Home') next = all[0]
    else if (e.key === 'End') next = all.at(-1)
    else return
    e.preventDefault()
    next?.focus()
    if (next !== field.current) next?.scrollIntoView?.({ block: 'nearest' })
  }

  return (
    <>
      {tagCounts.length > FIND_FROM && (
        <div className="nav-find">
          <input
            ref={field}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onFieldKey}
            placeholder="Filter tags"
            aria-label="Filter tags"
            aria-controls="nav-tags-list"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
      )}
      {pinned && (
        <div className="nav-row nav-pinned">
          <TagButton t={pinned[0]} n={pinned[1]} label={pinned[0]} depth={0} settings={settings} active onTag={onTag} />
          <button className="btn icon nav-clear" aria-label={`Clear tag ${pinned[0]}`} title="Stop filtering by this tag" onClick={() => onTag(pinned[0])}>
            <X size={14} strokeWidth={1.5} aria-hidden />
          </button>
        </div>
      )}
      {rows.length === 0 ? (
        <p className="nav-none" role="status">No tags match</p>
      ) : (
        <div className="nav-scroll">
          <ul id="nav-tags-list" ref={list} aria-labelledby={labelId} onKeyDown={onListKey}>
            {rows.map((r) => (
              <li key={r.tag}>
                <TagButton t={r.tag} n={r.n} label={r.label} depth={r.depth} settings={settings} active={r.tag === tag} onTag={onTag} tabIndex={r.tag === stop ? 0 : -1} onFocus={() => setCur(r.tag)} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}
