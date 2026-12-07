import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { ArrowLeft, Search } from 'lucide-react'
import { navigate } from '../../app/route'
import { HelpBody } from '../../help/HelpBody'
import { searchHelp } from '../../help/search'
import { HELP_TOPICS } from '../../help/topics'
import { useUi } from '../../store/ui'
import { Dialog } from '../kit/Dialog'
import { HelpShortcuts } from './HelpShortcuts'
import { Tooltip } from '../tooltip/Tooltip'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
const byId = (id: string | null) => HELP_TOPICS.find((t) => t.id === id)

/** A phone: focusing search would pop the keyboard, so Close takes focus; the scrim stays (P3-077). */
const coarseFocus = (dlg: HTMLDialogElement) =>
  window.matchMedia?.('(pointer: coarse)').matches ? dlg.querySelector<HTMLElement>('.modal-h .btn') : null

/**
 * The docked help panel: search, results, one topic at a time. State lives in useUi.help so any
 * control can open it. `onTour` adds a "Take the tour" footer button (the tour is wired in by the Shell).
 */
export function HelpPanel({ onTour }: { onTour?(): void }) {
  const { open, topicId } = useUi((s) => s.help)
  return <Dialog open={open} title="Help" onClose={() => useUi.getState().closeHelp()} wide className="help-panel" initialFocus={coarseFocus} footer={<Footer onTour={onTour} topicId={topicId} />}>
    <Body topic={byId(topicId)} />
  </Dialog>
}

/** Pushes the full page; first records the panel topic as this entry's hash so Back returns to it (P3-078). */
function openFull(topicId: string | null) {
  if (topicId && !new URLSearchParams(location.search).has('go')) history.replaceState(null, '', `${location.pathname}${location.search}#/help/${topicId}`)
  navigate(topicId ? `#/help/${topicId}?page` : '#/help')
}

/** Open full help: the topic showing (else the index) on the full help page, in place of the library. */
function Footer({ onTour, topicId }: { onTour?(): void; topicId: string | null }) {
  const leave = (then: () => void) => () => (useUi.getState().closeHelp(), then())
  return (
    <>
      <Tooltip label={topicId ? 'Read this topic on the full help page' : 'Browse every topic on the full help page'}>
        <button type="button" className="btn" onClick={leave(() => openFull(topicId))}>
          Open full help
        </button>
      </Tooltip>
      <Tooltip label="See and change every shortcut">
        <button type="button" className="btn" onClick={leave(() => useUi.getState().openDialog('keyboard'))}>
          Keyboard shortcuts
        </button>
      </Tooltip>
      {onTour && (
        <Tooltip label="A short walk through the main controls">
          <button type="button" className="btn" onClick={leave(onTour)}>
            Take the tour
          </button>
        </Tooltip>
      )}
    </>
  )
}

function Body({ topic }: { topic: ReturnType<typeof byId> }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listId = useId()
  const top = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const seen = useRef(topic?.id) // what the last effect saw; the topic open on mount keeps the search focus
  const results = searchHelp(query)
  const shown = Math.min(active, results.length - 1)

  useEffect(() => {
    top.current?.closest('.modal-b')?.scrollTo?.(0, 0)
    // a topic opens: move to its title so it is announced; Back: return to the search field
    if (topic?.id !== seen.current) (topic ? heading : field).current?.focus()
    seen.current = topic?.id
  }, [topic?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const show = (id: string) => useUi.getState().openHelp(id)
  const type = (v: string) => (setQuery(v), setActive(0), topic && useUi.getState().openHelp())
  const onKey = (e: KeyboardEvent) => {
    if (topic || !results.length) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((shown + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      show(results[shown].id)
    }
  }
  // Links between topics stay in the panel; other help pages leave it.
  const onLink = (e: MouseEvent) => {
    const href = (e.target as Element).closest?.('a')?.getAttribute('href') ?? ''
    if (!href.startsWith('#/help')) return
    const id = href.slice('#/help/'.length)
    if (!byId(id)) return useUi.getState().closeHelp()
    e.preventDefault()
    show(id)
  }

  return (
    <div ref={top} onClick={onLink}>
      <label className="help-search">
        <Search {...I} />
        <input
          type="search"
          role="combobox"
          aria-label="Search help"
          aria-expanded={!topic}
          ref={field}
          aria-controls={topic ? undefined : listId}
          aria-activedescendant={!topic && results.length ? `${listId}-${shown}` : undefined}
          value={query}
          onChange={(e) => type(e.target.value)}
          onKeyDown={onKey}
          placeholder="Search help…"
          autoComplete="off"
        />
      </label>
      {topic ? (
        <article className="help-topic">
          <Tooltip label={query.trim() ? 'Back to the topics that match your search' : 'Back to the list of help topics'}>
            <button type="button" className="btn" onClick={() => useUi.getState().openHelp()}>
              <ArrowLeft {...I} />
              {query.trim() ? 'Back to results' : 'All topics'}
            </button>
          </Tooltip>
          <h3 ref={heading} tabIndex={-1}>{topic.title}</h3>
          <HelpBody source={topic.body} offset={2} />
          {topic.id === 'keyboard-shortcuts' && <HelpShortcuts />}
          {!!topic.related?.length && (
            <>
              <h4>Related topics</h4>
              <ul className="help-related">
                {topic.related.flatMap((id) => byId(id) ?? []).map((r) => (
                  <li key={r.id}>
                    <button type="button" data-tip="none" className="help-result" onClick={() => show(r.id)}>
                      {r.title}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </article>
      ) : (
        <>
          <p role="status" className="help-count">
            {results.length ? `${results.length} ${results.length === 1 ? 'topic' : 'topics'}` : `No topic matches “${query.trim()}”. Try fewer or different words.`}
          </p>
          <ul id={listId} role="listbox" aria-label="Help topics" className="help-results">
            {results.map((t, i) => (
              <li
                key={t.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === shown}
                className={i === shown ? 'on' : undefined}
                onClick={() => show(t.id)}
              >
                {t.title}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
