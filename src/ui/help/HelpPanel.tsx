import { useEffect, useRef, type MouseEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { navigate } from '../../app/route'
import { pageUrl } from '../../app/pageUrl'
import { HelpBody } from '../../help/HelpBody'
import { HELP_SECTIONS, HELP_TOPICS } from '../../help/topics'
import { useUi } from '../../store/ui'
import { Dialog } from '../kit/Dialog'
import { HelpNav, HelpOverview } from './HelpNav'
import { HelpShortcuts } from './HelpShortcuts'
import { Tooltip } from '../tooltip/Tooltip'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
const byId = (id: string | null) => HELP_TOPICS.find((t) => t.id === id)
const href = (id: string) => `#/help/${id}`

/** A phone: focusing search would pop the keyboard, so Close takes focus; the scrim stays (P3-077). */
const coarseFocus = (dlg: HTMLDialogElement) =>
  window.matchMedia?.('(pointer: coarse)').matches ? dlg.querySelector<HTMLElement>('.modal-h .btn') : null

/**
 * The help panel, over the app: the side nav (search, topics) beside one topic, or beside the overview of every
 * topic. State lives in useUi.help so any control can open it. `onTour` adds a "Take the tour" footer button
 * (the tour is wired in by the Shell).
 */
export function HelpPanel({ onTour }: { onTour?(): void }) {
  const { open, topicId } = useUi((s) => s.help)
  return <Dialog open={open} title="Help" onClose={() => useUi.getState().closeHelp()} wide className="help-panel" initialFocus={coarseFocus} footer={<Footer onTour={onTour} topicId={topicId} />}>
    <Body topic={byId(topicId)} />
  </Dialog>
}

/** Pushes the full page; first records the panel topic as this entry's hash so Back returns to it (P3-078). */
function openFull(topicId: string | null) {
  if (topicId && !new URLSearchParams(location.search).has('go')) history.replaceState(null, '', pageUrl(`#/help/${topicId}`))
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
  const main = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const seen = useRef(topic?.id) // what the last effect saw; the topic open on mount keeps the search focus

  useEffect(() => {
    main.current?.scrollTo?.(0, 0)
    // a topic (or All topics) opens: move to its title so it is announced; the nav keeps its search and scroll
    if (topic?.id !== seen.current) heading.current?.focus()
    seen.current = topic?.id
  }, [topic?.id])

  const show = (id: string) => useUi.getState().openHelp(id)
  const keys = () => (useUi.getState().closeHelp(), useUi.getState().openDialog('keyboard')) // as the footer's Keyboard shortcuts
  // Links between topics stay in the panel; other help pages leave it.
  const onLink = (e: MouseEvent) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return // a new tab or window: the browser's own
    const to = (e.target as Element).closest?.('a')?.getAttribute('href') ?? ''
    if (!to.startsWith('#/help')) return
    const id = to.slice('#/help/'.length)
    if (!byId(id)) return useUi.getState().closeHelp()
    e.preventDefault()
    show(id)
  }

  return (
    <div className="help-cols" onClick={onLink}>
      <HelpNav topics={HELP_TOPICS} sections={HELP_SECTIONS} current={topic?.id ?? null} href={href} open={show} onKeys={keys} />
      <div ref={main} className="help-main">
        {topic ? (
          <article className="help-topic">
            <Tooltip label="Back to the list of help topics">
              <button type="button" className="btn" onClick={() => useUi.getState().openHelp()}>
                <ArrowLeft {...I} />
                All topics
              </button>
            </Tooltip>
            <h3 ref={heading} tabIndex={-1}>
              {topic.title}
            </h3>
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
          <div className="help-topic">
            <h3 ref={heading} tabIndex={-1}>
              All topics
            </h3>
            <HelpOverview topics={HELP_TOPICS} sections={HELP_SECTIONS} href={href} level={4} />
          </div>
        )}
      </div>
    </div>
  )
}
