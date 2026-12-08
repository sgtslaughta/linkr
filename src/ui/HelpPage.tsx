import { useEffect, useRef, type MouseEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { navigate } from '../app/route'
import { HelpBody } from '../help/HelpBody'
import { HELP_SECTIONS, HELP_TOPICS } from '../help/topics'
import { HelpNav, HelpOverview } from './help/HelpNav'
import { HelpShortcuts } from './help/HelpShortcuts'
import { HowItWorks } from './welcome/HowItWorks'
import { Tooltip } from './tooltip/Tooltip'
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

/** Every topic the page can show, How Linkr works first; the sections with it leading Start here (R19). */
const TOPICS = [HOW, ...HELP_TOPICS]
const SECTIONS = HELP_SECTIONS.map((s, i) => (i ? s : { ...s, ids: [HOW_ID, ...s.ids] }))
const title = (id: string) => TOPICS.find((t) => t.id === id)?.title ?? id
/** A topic on this page (not the panel over the library). */
const page = (id: string) => `#/help/${id}?page`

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
    <div className="help-layout">
      <HelpNav topics={TOPICS} sections={SECTIONS} current={inTopic ? topic : null} href={page} open={(id) => navigate(page(id))} />
      <main className="help-page" ref={root} onClick={onLink}>
        <Tooltip label={inTopic ? 'Back to the help index' : 'Return to your links'}>
          <button type="button" className="btn" onClick={() => navigate(inTopic ? '#/help' : '#/')}>
            <ArrowLeft {...I} />
            {inTopic ? 'All topics' : 'Back to library'}
          </button>
        </Tooltip>
        {topic === HOW_ID ? (
          <HowPage />
        ) : t ? (
          <TopicPage t={t} />
        ) : (
          <>
            <h1>Help</h1>
            <HelpOverview topics={TOPICS} sections={SECTIONS} href={page} level={2} />
          </>
        )}
      </main>
    </div>
  )
}
