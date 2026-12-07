import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { ArrowLeft, Search } from 'lucide-react'
import { searchHelp } from '../help/search'
import { navigate } from '../app/route'
import { HelpBody } from '../help/HelpBody'
import { HELP_SECTIONS, HELP_TOPICS } from '../help/topics'
import { HelpShortcuts } from './help/HelpShortcuts'
import { HowItWorks } from './welcome/HowItWorks'
import { Tooltip } from './tooltip/Tooltip'
import { plural } from '../text/plural'
import type { HelpTopic } from '../help/types'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
export const HOW_ID = 'how-it-works'

const NEXT = [
  ['Choose a home', 'Pick where your file lives. You can move it or add another place later.'],
  ['Add your links', 'Import your browser’s bookmarks, or add links as you go.'],
  ['Open it anywhere', 'If your file is in GitHub, GitLab, S3 or a shared drive, point Linkr at it from any device. A file kept in this browser stays on this device. After the first visit Linkr opens without a network; changes save once your storage is reachable again, for storage Linkr can write to by itself (not download-on-save or read-only sources).'],
]

function HowPage() {
  return (
    <>
      <h1 tabIndex={-1}>How Linkr works</h1>
      <p className="lede">{LEDE}</p>
      <HowItWorks large />
      <ol className="hiw-next">
        {NEXT.map(([t, d], i) => (
          <li key={t}>
            <b>
              <span className="mono">{i + 1}</span>
              {t}
            </b>
            <span>{d}</span>
          </li>
        ))}
      </ol>
    </>
  )
}

const LEDE = 'Linkr is a page that runs in your browser. Your links are one YAML file, kept wherever you choose. No Linkr server ever sees it.'
/** How Linkr works as a searchable entry (its page is HowPage, not a markdown topic). */
const HOW: HelpTopic = { id: HOW_ID, title: 'How Linkr works', keywords: ['overview', 'file', 'device', 'offline'], body: [LEDE, ...NEXT.flat()].join(' ') }

const title = (id: string) => HELP_TOPICS.find((t) => t.id === id)?.title ?? id
/** A topic on this page (not the docked panel over the library). */
const page = (id: string) => `#/help/${id}?page`

/** The index: a search over every topic, else four sections (R19), How Linkr works first. */
function HelpIndex() {
  const [q, setQ] = useState('')
  const found = q.trim() ? searchHelp(q, [HOW, ...HELP_TOPICS]) : null
  return (
    <>
      <h1>Help</h1>
      <label className="help-search">
        <Search {...I} />
        <input type="search" aria-label="Search help" placeholder="Search help…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      </label>
      {found ? (
        <>
          <p role="status" className="help-count">
            {found.length ? plural(found.length, 'topic') : `No topic matches “${q.trim()}”. Try fewer or different words.`}
          </p>
          <ul className="help-topics">
            {found.map((x) => (
              <li key={x.id}>
                <a href={page(x.id)}>{x.title}</a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        HELP_SECTIONS.map((s, i) => (
          <section key={s.title} className="help-sec" aria-labelledby={`help-sec-${i}`}>
            <h2 id={`help-sec-${i}`}>{s.title}</h2>
            <ul className="help-topics">
              {i === 0 && (
                <li>
                  <a href={page(HOW_ID)}>How Linkr works</a>
                </li>
              )}
              {s.ids.map((id) => (
                <li key={id}>
                  <a href={page(id)}>{title(id)}</a>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  )
}

/** One topic, full width: its body, the shortcut table for Keyboard shortcuts, then related topics. */
function TopicPage({ t }: { t: HelpTopic }) {
  return (
    <article className="help-topic-page">
      <h1 tabIndex={-1}>{t.title}</h1>
      <HelpBody source={t.body} />
      {t.id === 'keyboard-shortcuts' && <HelpShortcuts />}
      {!!t.related?.length && (
        <section aria-labelledby="help-related">
          <h2 id="help-related">Related topics</h2>
          <ul className="help-topics">
            {t.related.map((id) => (
              <li key={id}>
                <a href={page(id)}>{title(id)}</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}

/** The `#/help` index and the `#/help/<topic>?page` pages. */
export function HelpPage({ topic }: { topic: string }) {
  const t = HELP_TOPICS.find((x) => x.id === topic)
  const inTopic = !!t || topic === HOW_ID
  const root = useRef<HTMLElement>(null)
  useEffect(() => {
    // a new page: start at its top and move focus to its title, so it is announced
    document.documentElement.scrollTop = 0
    if (inTopic) root.current?.querySelector<HTMLElement>('h1')?.focus()
  }, [topic, inTopic])
  // Links between topics stay on this page instead of opening the panel over the library.
  const onLink = (e: MouseEvent) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return // a new tab or window: the browser's own
    const href = (e.target as Element).closest?.('a')?.getAttribute('href') ?? ''
    if (!/^#\/help\/[a-z0-9-]+$/.test(href)) return
    e.preventDefault()
    navigate(page(href.slice('#/help/'.length)))
  }
  return (
    <main className="help-page" ref={root} onClick={onLink}>
      <Tooltip label={inTopic ? 'Back to the help index' : 'Return to your links'}>
        <button type="button" className="btn" onClick={() => navigate(inTopic ? '#/help' : '#/')}>
          <ArrowLeft {...I} />
          {inTopic ? 'All topics' : 'Back to library'}
        </button>
      </Tooltip>
      {topic === HOW_ID ? <HowPage /> : t ? <TopicPage t={t} /> : <HelpIndex />}
    </main>
  )
}
