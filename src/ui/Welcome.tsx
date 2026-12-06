import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { parseRoute } from '../app/route'
import { openDraft, openFileCopy, startFresh } from '../storage/connect'
import type { FileHandle } from '../storage/file'
import { Dialog } from './kit/Dialog'
import { toast } from './kit/toast'
import { MAX_IMPORT_BYTES, TOO_BIG } from './importPreview'
import { EncryptFields, KindFields, useSourceForm } from './SourceFields'
import { toDraft } from './sourceForm'
import { HowItWorks } from './welcome/HowItWorks'

type Path = 'gist' | 'open' | null
const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const

interface RowProps {
  no: string
  title: string
  desc: string
  tip: string
  onClick?: () => void
  /** Disclosure rows: whether the panel is shown. */
  open?: boolean
  disabledNote?: string
  children?: ReactNode
}

/** One way in: catalog number, title, one-line description; optionally expands a form below. */
function Row({ no, title, desc, tip, onClick, open, disabledNote, children }: RowProps) {
  const id = useId()
  const disclosure = open !== undefined
  return (
    <li className={`path${open ? ' open' : ''}`}>
      <div className="path-top">
        <button
          type="button"
          className="path-h"
          onClick={onClick}
          disabled={!!disabledNote}
          aria-expanded={disclosure ? open : undefined}
          aria-controls={disclosure ? `${id}-p` : undefined}
          aria-describedby={`${id}-d`}
          title={tip}
        >
          <span className="path-no" aria-hidden>
            {no}
          </span>
          <span className="path-t">{title}</span>
          {disabledNote ? (
            <span className="path-soon">{disabledNote}</span>
          ) : disclosure ? (
            <ChevronDown {...I} className="path-i" />
          ) : (
            <ArrowRight {...I} className="path-i" />
          )}
        </button>
        <p id={`${id}-d`} className="path-d">
          {desc}
        </p>
      </div>
      {open && (
        <div id={`${id}-p`} className="path-p">
          {children}
        </div>
      )}
    </li>
  )
}

const Err = ({ msg }: { msg: string }) =>
  msg ? (
    <p className="form-err" role="alert">
      {msg}
    </p>
  ) : null

function GistForm() {
  const { f, set, errors, busy, error, submit } = useSourceForm({ kind: 'gist' })
  const go = (e: FormEvent) => {
    e.preventDefault()
    void submit(async (form) => {
      await openDraft(toDraft(form))
      toast(form.gistMode === 'new' ? 'Created a secret Gist. Your library syncs there now.' : 'Connected to your Gist.')
    })
  }
  return (
    <form className="path-form" onSubmit={go} noValidate>
      <KindFields f={f} set={set} errors={errors} />
      <EncryptFields f={f} set={set} errors={errors} />
      <Err msg={error} />
      <div className="path-acts">
        <button type="submit" className="btn pri" disabled={busy} title="Check the token and connect the Gist (Enter)">
          {busy ? 'Connecting…' : 'Connect Gist'}
        </button>
        <a className="lnk" href="https://github.com/settings/tokens/new?scopes=gist&description=Linkr" target="_blank" rel="noreferrer" title="Opens GitHub in a new tab with the gist scope ticked">
          Create a token on GitHub
        </a>
      </div>
    </form>
  )
}

const hasPicker = () => typeof window !== 'undefined' && 'showOpenFilePicker' in window
type Picker = (o: object) => Promise<FileHandle[]>

function OpenForm() {
  const { f, set, errors, busy, error, setError, submit } = useSourceForm({ kind: 'url' })
  const input = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)

  /** With a handle the file itself is the source (saves go back to it); without, a browser copy. */
  const openFile = async (file: File, handle?: FileHandle) => {
    if (file.size > MAX_IMPORT_BYTES) return setError(TOO_BIG)
    setReading(true)
    setError('')
    try {
      await openFileCopy(file.name, await file.text(), handle)
      toast(handle ? `Opened ${file.name}. Changes save to this file.` : `Opened a copy of ${file.name} in this browser.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setReading(false)
    }
  }
  const choose = async () => {
    if (!hasPicker()) return input.current?.click()
    try {
      const pick = (window as unknown as { showOpenFilePicker: Picker }).showOpenFilePicker
      const [h] = await pick({ types: [{ description: 'Linkr YAML', accept: { 'text/yaml': ['.yaml', '.yml'] } }] })
      await openFile(await h.getFile(), h)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError('Could not read that file. Try again, or choose another.')
    }
  }
  const go = (e: FormEvent) => {
    e.preventDefault()
    void submit(async (form) => {
      const d = toDraft(form)
      await openDraft(d)
      toast(`Opened ${d.cfg.name}. It is read-only.`)
    })
  }

  return (
    <form className="path-form" onSubmit={go} noValidate>
      <KindFields f={f} set={set} errors={errors} />
      <div className="path-acts">
        <button type="submit" className="btn pri" disabled={busy || reading} title="Load the file at this URL, read-only (Enter)">
          {busy ? 'Opening…' : 'Open URL'}
        </button>
        <span className="or" aria-hidden>
          or
        </span>
        <button type="button" className="btn" disabled={busy || reading} onClick={() => void choose()} title="Pick a linkr.yaml from this computer">
          {reading ? 'Reading…' : 'Choose a file…'}
        </button>
        <input ref={input} type="file" accept=".yaml,.yml" hidden onChange={(e) => e.target.files?.[0] && void openFile(e.target.files[0])} />
      </div>
      <p className="note">A file opens as a copy in this browser. The original is not changed.</p>
      <Err msg={error} />
    </form>
  )
}

/** First run: four ways to give the library a home. The labeled sample stays visible behind. */
export function Welcome({ onClose, onImport }: { onClose(): void; /** After the fresh library exists. */ onImport?: () => void }) {
  const [path, setPath] = useState<Path>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const toggle = (p: Path) => setPath((x) => (x === p ? null : p))

  /** Start an empty library in this browser; `then` replaces the welcome toast (Import goes on to its dialog). */
  const fresh = async (then?: () => void) => {
    setBusy(true)
    setError('')
    try {
      await startFresh()
      if (then) then()
      // Not over the setup or add page, which say what to do next themselves.
      else if (parseRoute(location).kind === 'home') toast('Your library lives in this browser. Add a group to begin.')
    } catch {
      setError('This browser would not let Linkr store data. Private windows can block it. Try a normal window.')
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      wide
      title="Welcome to Linkr"
      onClose={onClose}
      footer={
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
      }
    >
      <HowItWorks />
      <p className="welcome-lede">Choose where your YAML file lives. You can add more places or move it later from Sources.</p>
      <ol className="paths">
        <Row
          no="01"
          title="Start fresh"
          desc="Keep your library in this browser. Nothing leaves this device."
          tip="Create an empty library stored in this browser"
          onClick={busy ? undefined : () => void fresh()}
        />
        <Row
          no="02"
          title="Connect GitHub Gist"
          desc="Sync across devices through a secret Gist in your GitHub account."
          tip="Store the library in a GitHub Gist, using a token you provide"
          open={path === 'gist'}
          onClick={() => toggle('gist')}
        >
          <GistForm />
        </Row>
        <Row
          no="03"
          title="Open URL or file"
          desc="Open a linkr.yaml from the web, read-only, or from this computer."
          tip="Open an existing linkr.yaml"
          open={path === 'open'}
          onClick={() => toggle('open')}
        >
          <OpenForm />
        </Row>
        <Row
          no="04"
          title="Import browser bookmarks"
          desc="Bring in the bookmarks file your browser exports."
          tip="Start a library in this browser, then choose your browser's bookmarks HTML file"
          onClick={busy ? undefined : () => void fresh(onImport)}
        />
      </ol>
      <Err msg={error} />
    </Dialog>
  )
}
