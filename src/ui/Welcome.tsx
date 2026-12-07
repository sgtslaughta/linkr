import { useState } from 'react'
import { ArrowLeft, Cloud, HardDrive } from 'lucide-react'
import { startFresh } from '../storage/connect'
import { BookmarkletSteps } from './BookmarkletTip'
import { Dialog } from './kit/Dialog'
import { LogoMark } from './LogoMark'
import type { Scope } from './sources/kinds'
import { useDiscard } from './sources/useDiscard'
import { Wizard } from './sources/Wizard'
import { HowItWorks } from './welcome/HowItWorks'
import { OpenExisting } from './welcome/OpenExisting'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
const BIG = { size: 24, strokeWidth: 1.5 } as const

const WHERE: { scope: Scope; title: string; desc: string; icon: typeof HardDrive }[] = [
  { scope: 'local', title: 'Local', desc: 'This browser, or a linkr.yaml on this computer or a shared drive. Start fresh or open a linkr.yaml.', icon: HardDrive },
  { scope: 'remote', title: 'Remote', desc: 'GitHub, GitLab, S3 or a web address. Open it from any device.', icon: Cloud },
]

/** First run: local or remote (each opens the setup wizard at Where, narrowed), import, or explore the demo behind. */
export function Welcome({ onClose, onImport }: { onClose(): void; /** After the fresh library exists. */ onImport?: () => void }) {
  const [scope, setScope] = useState<Scope | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { touched, guard, confirm, reset } = useDiscard()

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
        footer={
          !scope && (
            <>
              <span className="welcome-f">
                Nothing is saved until you choose where it lives. ·{' '}
                <a className="welcome-how" href="#/help/how-it-works" title="A short illustrated explanation of how Linkr works">
                  How Linkr works
                </a>
              </span>
              <span className="welcome-acts">
                <button type="button" className="btn" disabled={busy} onClick={() => void freshThenImport()} title="Start a library in this browser, then choose your browser's bookmarks HTML file">
                  Import browser bookmarks
                </button>
                <button type="button" className="btn pri" onClick={onClose} title="Close this and browse the demo library. Reopen with Get started.">
                  Explore the demo
                </button>
              </span>
            </>
          )
        }
      >
        {scope ? (
          <>
            <button type="button" className="btn wz-back" title="Back to the ways to start" onClick={() => guard(() => (reset(), setScope(null)))}>
              <ArrowLeft {...I} />
              Ways to start
            </button>
            <Wizard key={scope} only={scope} fresh touchedRef={touched} onDone={() => undefined} />
          </>
        ) : (
          <>
            <HowItWorks />
            <h2 className="welcome-q">Where should your library live?</h2>
            <div className="welcome-where">
              {WHERE.map(({ scope: s, title, desc, icon: Icon }) => (
                <button key={s} type="button" className="ch-o welcome-o" onClick={() => setScope(s)} title={desc}>
                  <span className="ch-i" aria-hidden>
                    <Icon {...BIG} />
                  </span>
                  <span className="ch-t">{title}</span>
                  <span className="ch-d">{desc}</span>
                </button>
              ))}
            </div>
            <OpenExisting busy={busy} onBusy={setBusy} onError={setError} onOpened={onClose} />
            <details className="welcome-bm">
              <summary title="Save any page into Linkr with one click">Save from any page</summary>
              <BookmarkletSteps />
            </details>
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
