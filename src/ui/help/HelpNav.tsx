import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { List, Search } from 'lucide-react'
import { searchHelp } from '../../help/search'
import { snippet, split, summary } from '../../help/snippet'
import { plural } from '../../text/plural'
import type { HelpTopic } from '../../help/types'
import { Tooltip } from '../tooltip/Tooltip'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
export type HelpSection = { title: string; ids: string[] }

interface NavProps {
  /** What search looks through, in reading order. */
  topics: HelpTopic[]
  sections: HelpSection[]
  /** The topic showing beside the nav (aria-current), null on the overview. */
  current: string | null
  href(id: string): string
  /** Enter in the search field: open this topic (the first result). */
  open(id: string): void
  /** No match: Keyboard shortcuts opens what the panel's footer button opens (the dialog); else the topic. */
  onKeys?(): void
}

/** `text` with the search terms marked. */
function Marked({ text, q }: { text: string; q: string }) {
  return <>{split(text, q).map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>
}

/** Summary or snippet text: `code` spans render as code (Q1), the rest with the search terms marked. */
export function Rich({ text, q = '' }: { text: string; q?: string }) {
  return <>{text.split('`').map((p, i) => (i % 2 ? <code key={i}>{p}</code> : <Marked key={i} text={p} q={q} />))}</>
}

const phone = () => !!window.matchMedia?.('(max-width: 599px)').matches

/**
 * The help side nav, beside every topic in the panel and on the full page: search on top, then the sections (or,
 * while typing, the matches). Up/Down move through the field and the list, Enter opens. Below 600px it folds to a
 * sticky bar (search + Topics) whose list opens in place.
 */
export function HelpNav({ topics, sections, current, href, open, onKeys }: NavProps) {
  const [q, setQ] = useState('')
  const [shown, setShown] = useState(false) // phones: the list is open
  const listId = useId()
  const root = useRef<HTMLElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const found = q.trim() ? searchHelp(q, topics) : null
  const titleOf = (id: string) => topics.find((t) => t.id === id)?.title ?? id
  const clear = () => (setQ(''), field.current?.focus())
  // a deep link or a related topic: bring the current entry into the nav's view, never scrolling the page
  useEffect(() => {
    root.current?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest' })
  }, [current])

  const onField = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || !found?.length) return
    e.preventDefault()
    setShown(false)
    open(found[0].id)
  }
  // Esc: in the field it clears the search first; anywhere in the nav it then folds the phone list; the next closes help
  const onEsc = (e: KeyboardEvent) => {
    if (e.target === field.current && q) setQ('')
    else if (shown && phone()) {
      setShown(false)
      toggle.current?.focus()
    } else return
    e.preventDefault()
    e.stopPropagation()
  }
  const onNavKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return onEsc(e)
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    if (e.key === 'ArrowDown' && !shown) flushSync(() => setShown(true))
    const items = [field.current!, ...root.current!.querySelectorAll<HTMLElement>('.help-nav-list a')]
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (i < 0) return
    e.preventDefault()
    items[e.key === 'ArrowDown' ? Math.min(i + 1, items.length - 1) : Math.max(i - 1, 0)].focus()
  }
  /** A topic link; a search result adds the line it was found in, read as the link's description. */
  const item = (id: string, line?: ReactNode) => (
    <li key={id}>
      <a
        href={href(id)}
        aria-current={id === current ? 'page' : undefined}
        aria-label={line ? titleOf(id) : undefined}
        aria-describedby={line ? `${listId}-${id}` : undefined}
      >
        {line ? (
          <>
            <span className="help-nav-t">
              <Marked text={titleOf(id)} q={q} />
            </span>
            <span id={`${listId}-${id}`} className="help-nav-s">
              {line}
            </span>
          </>
        ) : (
          titleOf(id)
        )}
      </a>
    </li>
  )

  return (
    <nav ref={root} className="help-nav" aria-label="Help topics" data-open={shown || undefined} onKeyDown={onNavKey}>
      <div className="help-nav-bar">
        <label className="help-search">
          <Search {...I} />
          <input
            ref={field}
            type="search"
            aria-label="Search help"
            aria-controls={listId}
            placeholder="Search help…"
            value={q}
            onChange={(e) => (setQ(e.target.value), setShown(true))}
            onKeyDown={onField}
            autoComplete="off"
          />
        </label>
        <Tooltip label={shown ? 'Hide the list of help topics' : 'Show the list of help topics'}>
          <button ref={toggle} type="button" className="btn help-nav-toggle" aria-expanded={shown} aria-controls={listId} onClick={() => setShown(!shown)}>
            <List {...I} />
            Topics
          </button>
        </Tooltip>
      </div>
      <div id={listId} className="help-nav-list" onClick={(e) => (e.target as Element).closest('a') && setShown(false)}>
        <p role="status" className="help-count">
          {found && (found.length ? plural(found.length, 'topic') : `No help matches “${q.trim()}”`)}
        </p>
        {found ? (
          <>
            {!!found.length && <ul className="help-nav-items help-nav-found">{found.map((t) => item(t.id, <Rich text={snippet(t, q)} q={q} />))}</ul>}
            <p className="help-nav-acts">
              {!found.length &&
                (onKeys ? (
                  <Tooltip label="See and change every shortcut">
                    <button type="button" className="btn" onClick={onKeys}>
                      Keyboard shortcuts
                    </button>
                  </Tooltip>
                ) : (
                  <a href={href('keyboard-shortcuts')}>Keyboard shortcuts</a>
                ))}
              <Tooltip label="Clear the search and list every topic">
                <button type="button" className="btn" onClick={clear}>
                  Clear search
                </button>
              </Tooltip>
            </p>
          </>
        ) : (
          sections.map((s, i) => (
            <div key={s.title} className="help-nav-sec">
              <p id={`${listId}-${i}`} className="help-nav-h">
                {s.title}
              </p>
              <ul className="help-nav-items" aria-labelledby={`${listId}-${i}`}>
                {s.ids.map((id) => item(id))}
              </ul>
            </div>
          ))
        )}
      </div>
    </nav>
  )
}

/** The overview beside the nav: every section with each topic's one-line summary. `level` is the sections' heading. */
export function HelpOverview({ topics, sections, href, level }: Omit<NavProps, 'current' | 'open'> & { level: 2 | 4 }) {
  const H = `h${level}` as const
  return sections.map((s) => (
    <section key={s.title} className="help-sec" aria-label={s.title}>
      <H>{s.title}</H>
      <ul className="help-topics">
        {s.ids
          .flatMap((id) => topics.find((t) => t.id === id) ?? [])
          .map((t) => (
            <li key={t.id}>
              <a href={href(t.id)}>{t.title}</a>
              <span>
                <Rich text={summary(t)} />
              </span>
            </li>
          ))}
      </ul>
    </section>
  ))
}
