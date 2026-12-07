import { useEffect, useState } from 'react'
import { Cloud, HardDrive } from 'lucide-react'
import { startFresh } from '../storage/connect'
import { useRoute } from '../app/route'
import { BookmarkletPrompt } from './BookmarkletTip'
import { Dialog } from './kit/Dialog'
import { LogoMark } from './LogoMark'
import type { Scope } from './sources/kinds'
import { useDiscard } from './sources/useDiscard'
import { Wizard } from './sources/Wizard'
import { HowItWorks } from './welcome/HowItWorks'
import { OpenExisting } from './welcome/OpenExisting'
import { Tooltip } from './tooltip/Tooltip'

const BIG = { size: 24, strokeWidth: 1.5 } as const

const WHERE: { scope: Scope; title: string; desc: string; icon: typeof HardDrive }[] = [
  { scope: 'local', title: 'Local', desc: 'This browser, or a file on this computer or a shared drive.', icon: HardDrive },
  { scope: 'remote', title: 'Remote', desc: 'GitHub, GitLab, S3 or a web address. Open it from any device.', icon: Cloud },
]

/** Open on the heading, so Tab walks the dialog in reading order (Close, the steps, the cards, the footer). */
const headingFirst = (d: HTMLDialogElement) => {
  const h = d.querySelector<HTMLElement>('.modal-h h2')
  h?.setAttribute('tabindex', '-1')
  return h
}

/** First run: local or remote (each opens the setup wizard at Where, narrowed), import, or explore the demo behind. */
export function Welcome({ onClose, onImport, viaBookmarklet }: { onClose(): void; /** After the fresh library exists. */ onImport?: () => void; /** A bookmarklet page is waiting: the how-to is done, say what happens next. */ viaBookmarklet?: boolean }) {
  const [scope, setScope] = useState<Scope | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { touched, guard, confirm, reset } = useDiscard()
  // "Set up" (or any #/setup) leaves Welcome for the Setup page: a modal over it would hide where the link went (T9)
  const toSetup = useRoute().kind === 'setup'
  useEffect(() => {
    if (toSetup) onClose()
  }, [toSetup, onClose])

  /** Import: an empty library in this browser first, then the import dialog. */
  const freshThenImport = async () => {
    setBusy(true)
    setError('')
    try {
      await startFresh()
      onImport?.()
    } catch {
      setError('This browser would not let Linkr store data. Private windows can block it. Try a normal window.')
      setBusy(false)
    }
  }

  return (
    <>
      <Dialog
        open
        wide
        className="welcome-modal"
        title={scope ? 'Add a source' : 'Welcome to Linkr'}
        icon={scope ? undefined : <LogoMark size={28} />}
        onClose={() => guard(onClose)}
        initialFocus={headingFirst}
        footer={
          !scope && (
            <>
              <span className="welcome-f">
                Nothing is saved until you choose where it lives. ·{' '}
                <Tooltip label="A short illustrated explanation of how Linkr works">
                  <a className="welcome-how" href="#/help/how-it-works">
                    How Linkr works
                  </a>
                </Tooltip>
              </span>
              <span className="welcome-acts">
                <Tooltip label="Start a library here, then pick a bookmarks HTML file">
                  <button type="button" className="btn" disabled={busy} onClick={() => void freshThenImport()}>
                    Import bookmarks
                  </button>
                </Tooltip>
                <Tooltip label="Close this and browse the demo library">
                  <button type="button" className="btn pri" onClick={onClose}>
                    Explore the demo
                  </button>
                </Tooltip>
              </span>
            </>
          )
        }
      >
        {scope ? (
          <>
            <Wizard
              key={scope}
              only={scope}
              fresh
              touchedRef={touched}
              onDone={() => undefined}
              onExit={{ tip: 'Back to the ways to start', run: () => guard(() => (reset(), setScope(null))) }}
            />
          </>
        ) : (
          <>
            <HowItWorks />
            <h2 className="welcome-q">Where should your library live?</h2>
            <div className="welcome-where">
              {WHERE.map(({ scope: s, title, desc, icon: Icon }) => (
                <Tooltip label={desc} key={s}>
                  <button type="button" className="ch-o welcome-o" onClick={() => setScope(s)}>
                    <span className="ch-i" aria-hidden>
                      <Icon {...BIG} />
                    </span>
                    <span className="ch-t">{title}</span>
                    <span className="ch-d">{desc}</span>
                  </button>
                </Tooltip>
              ))}
            </div>
            {viaBookmarklet ? (
              <p className="note" role="note">
                Page sent by the bookmarklet. Pick where your library lives first, then you can save it.
              </p>
            ) : (
              <BookmarkletPrompt />
            )}
            <OpenExisting busy={busy} onBusy={setBusy} onError={setError} onOpened={onClose} />
            {error && (
              <p className="form-err" role="alert">
                {error}
              </p>
            )}
          </>
        )}
      </Dialog>
      {confirm}
    </>
  )
}
