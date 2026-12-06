import { useId, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { startFresh } from '../storage/connect'
import { Dialog } from './kit/Dialog'
import type { AddKind } from './sourceForm'
import { useDiscard } from './sources/useDiscard'
import { Wizard } from './sources/Wizard'
import { HowItWorks } from './welcome/HowItWorks'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const

interface RowProps {
  no: string
  title: string
  desc: string
  tip: string
  onClick?: () => void
}

/** One way in: catalog number, title, one-line description. */
function Row({ no, title, desc, tip, onClick }: RowProps) {
  const id = useId()
  return (
    <li className="path">
      <div className="path-top">
        <button type="button" className="path-h" onClick={onClick} aria-describedby={`${id}-d`} title={tip}>
          <span className="path-no" aria-hidden>
            {no}
          </span>
          <span className="path-t">{title}</span>
          <ArrowRight {...I} className="path-i" />
        </button>
        <p id={`${id}-d`} className="path-d">
          {desc}
        </p>
      </div>
    </li>
  )
}

/** First run: ways to give the library a home; each opens the setup wizard at Connect. The labeled sample stays behind. */
export function Welcome({ onClose, onImport }: { onClose(): void; /** After the fresh library exists. */ onImport?: () => void }) {
  const [kind, setKind] = useState<AddKind | null>(null)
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
        title={kind ? 'Add a source' : 'Welcome to Linkr'}
        onClose={() => guard(onClose)}
        footer={
          !kind && (
            <>
              <span className="welcome-f">
                Nothing is saved until you choose a home.{' '}
                <a className="welcome-how" href="#/help/how-it-works" title="A short illustrated explanation of how Linkr works">
                  How Linkr works
                </a>
              </span>
              <button type="button" className="btn" onClick={onClose} title="Close this and browse the sample library. Reopen with Get started.">
                Explore the sample first
              </button>
            </>
          )
        }
      >
        {kind ? (
          <>
            <button type="button" className="btn wz-back" title="Back to the ways to start" onClick={() => guard(() => (reset(), setKind(null)))}>
              <ArrowLeft {...I} />
              Ways to start
            </button>
            <Wizard key={kind} kind={kind} fresh touchedRef={touched} onDone={() => undefined} />
          </>
        ) : (
          <>
            <HowItWorks />
            <p className="welcome-lede">Choose where your YAML file lives. You can add more places or move it later from Sources.</p>
            <ol className="paths">
              <Row no="01" title="Start fresh" desc="Keep your library in this browser. Nothing leaves this device." tip="Set up an empty library stored in this browser" onClick={() => setKind('idb')} />
              <Row no="02" title="Connect GitHub Gist" desc="Sync across devices through a secret Gist in your GitHub account." tip="Store the library in a GitHub Gist, using a token you provide" onClick={() => setKind('gist')} />
              <Row no="03" title="Open URL or file" desc="Open a linkr.yaml from the web, read-only, or from this computer." tip="Open an existing linkr.yaml" onClick={() => setKind('url')} />
              <Row
                no="04"
                title="Import browser bookmarks"
                desc="Bring in the bookmarks file your browser exports."
                tip="Start a library in this browser, then choose your browser's bookmarks HTML file"
                onClick={busy ? undefined : () => void freshThenImport()}
              />
            </ol>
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
