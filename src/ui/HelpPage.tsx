import { ArrowLeft } from 'lucide-react'
import { navigate } from '../app/route'
import { HelpBody } from '../help/HelpBody'
import { HELP_TOPICS } from '../help/topics'
import { HowItWorks } from './welcome/HowItWorks'
import { Tooltip } from './tooltip/Tooltip'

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
      <p className="lede">
        Linkr is a page that runs in your browser. Your bookmarks are one YAML file, kept wherever you choose. No Linkr server ever
        sees it.
      </p>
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
        <>
          <h1>Help</h1>
          <ul className="help-topics">
            <li>
              <a href={`#/help/${HOW_ID}`}>How Linkr works</a>
            </li>
            {HELP_TOPICS.map((x) => (
              <li key={x.id}>
                <a href={`#/help/${x.id}`}>{x.title}</a>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}
