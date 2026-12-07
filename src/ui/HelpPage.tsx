import { useState } from 'react'
import { ArrowLeft, Search } from 'lucide-react'
import { searchHelp } from '../help/search'
import { navigate } from '../app/route'
import { HelpBody } from '../help/HelpBody'
import { HELP_SECTIONS, HELP_TOPICS } from '../help/topics'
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
      <h1>How Linkr works</h1>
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
                <a href={`#/help/${x.id}`}>{x.title}</a>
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
                  <a href={`#/help/${HOW_ID}`}>How Linkr works</a>
                </li>
              )}
              {s.ids.map((id) => (
                <li key={id}>
                  <a href={`#/help/${id}`}>{title(id)}</a>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  )
}

/** The `#/help` index and `#/help/<topic>` pages. */
export function HelpPage({ topic }: { topic: string }) {
  const t = HELP_TOPICS.find((x) => x.id === topic)
  return (
    <main className="help-page">
      <Tooltip label={t || topic === HOW_ID ? 'Back to the help index' : 'Return to your links'}>
        <button
          type="button"
          className="btn"
          onClick={() => navigate(t || topic === HOW_ID ? '#/help' : '#/')}
        >
          <ArrowLeft {...I} />
          {t || topic === HOW_ID ? 'All help' : 'Back to library'}
        </button>
      </Tooltip>
      {topic === HOW_ID ? (
        <HowPage />
      ) : t ? (
        <>
          <h1>{t.title}</h1>
          <HelpBody source={t.body} />
        </>
      ) : (
        <HelpIndex />
      )}
    </main>
  )
}
