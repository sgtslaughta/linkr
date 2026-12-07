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
import { Tooltip } from './tooltip/Tooltip'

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
                <Tooltip label="A short illustrated explanation of how Linkr works">
                  <a className="welcome-how" href="#/help/how-it-works">
                    How Linkr works
                  </a>
                </Tooltip>
              </span>
              <span className="welcome-acts">
                <Tooltip label="Start a library here, then pick a bookmarks HTML file">
                  <button type="button" className="btn" disabled={busy} onClick={() => void freshThenImport()}>
                    Import browser bookmarks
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
            <Tooltip label="Back to the ways to start">
              <button type="button" className="btn wz-back" onClick={() => guard(() => (reset(), setScope(null)))}>
                <ArrowLeft {...I} />
                Ways to start
              </button>
            </Tooltip>
            <Wizard key={scope} only={scope} fresh touchedRef={touched} onDone={() => undefined} />
          </>
        ) : (
          <>
            <HowItWorks />
            <h2 className="welcome-q">Where should your library live?</h2>
            <div className="welcome-where">
              {WHERE.map(({ scope: s, title, desc, icon: Icon }) => (
                <Tooltip label={desc}>
                  <button key={s} type="button" className="ch-o welcome-o" onClick={() => setScope(s)}>
                    <span className="ch-i" aria-hidden>
                      <Icon {...BIG} />
                    </span>
                    <span className="ch-t">{title}</span>
                    <span className="ch-d">{desc}</span>
                  </button>
                </Tooltip>
              ))}
            </div>
            <OpenExisting busy={busy} onBusy={setBusy} onError={setError} onOpened={onClose} />
            <details className="welcome-bm">
              <Tooltip label="Save any page into Linkr with one click">
                <summary>Save from any page</summary>
              </Tooltip>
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
