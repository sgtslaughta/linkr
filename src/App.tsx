import { useEffect, useState } from 'react'
import { useRoute } from './app/route'
import { FORMAT_VERSION } from './model/types'
import { boot, keepSampleCopy, useSources } from './storage/connect'
import { scheduleSave } from './storage/sync'
import { useLibrary, type SaveStatus } from './store/library'
import { AddFromPage } from './ui/AddFromPage'
import { ConflictDialog } from './ui/ConflictDialog'
import { ImportDialog } from './ui/ImportDialog'
import { PassphraseDialog } from './ui/PassphraseDialog'
import { HelpPage } from './ui/HelpPage'
import { HELP_TOPICS } from './help/topics'
import { SetupPage } from './ui/SetupPage'
import { Shell } from './ui/Shell'
import { SourceDialog } from './ui/SourceDialog'
import { goToPalette, useGoRoute } from './ui/useGoRoute'
import { toast } from './ui/kit/toast'
import { Welcome } from './ui/Welcome'
import { onWelcomeRequest } from './ui/welcomeRequest'
import { autoStartTour, tourReady } from './ui/tour/tourStore'
import { SAMPLE } from './sample'
import { parseUrlParams } from './urlParams'
import { Tooltip } from './ui/tooltip/Tooltip'

const TOUR_DELAY = 400

type Open = 'welcome' | 'sources' | 'conflict' | 'locked' | 'import' | null

/** The notice under the top bar, or null: the sample, or a read-only library. */
function useBanner(onStart: () => void, demo: boolean) {
  const ready = useSources((s) => s.ready) || demo
  const hasSource = useSources((s) => !!s.activeId)
  const readOnly = useLibrary((s) => s.readOnly)
  const sample = useSources((s) => s.sample)
  const status = useLibrary((s) => s.status)
  const message = useLibrary((s) => s.statusMessage)
  const newer = useLibrary((s) => s.collection.version > FORMAT_VERSION)
  if (!ready) return null
  const keep = () => keepSampleCopy().catch(() => toast.error('This browser would not let Linkr store data. Private windows can block it. Try a normal window.'))
  if (!hasSource)
    return (
      <div className="banner" role="note">
        <span className="banner-tag">Demo</span>
        <span>Demo library: changes aren't saved</span>
        <Tooltip label="Save the demo as it is now, as a library in this browser">
          <button type="button" className="btn" onClick={keep}>
            Keep a copy
          </button>
        </Tooltip>
        <Tooltip label="Choose where your own library lives">
          <button type="button" className="btn pri" onClick={onStart}>
            Get started
          </button>
        </Tooltip>
      </div>
    )
  if (!readOnly) return null
  // a chosen source has not loaded: the sample behind is read-only so nothing typed into it is lost
  if (sample)
    return (
      <div className="banner" role="note">
        <span className="banner-tag">Demo</span>
        <span>{status === 'error' || status === 'offline' ? `Your library couldn't be opened. ${message}` : 'Loading your library…'}</span>
      </div>
    )
  return (
    <div className="banner" role="note">
      <span className="banner-tag">Read-only</span>
      <span>{newer ? 'This file was made by a newer Linkr. Read-only.' : 'This source is read-only. To edit, use Sources and save the library to another place.'}</span>
    </div>
  )
}

export default function App() {
  const ready = useSources((s) => s.ready)
  const hasSource = useSources((s) => !!s.activeId)
  const status = useLibrary((s) => s.status)
  const route = useRoute()
  const message = useLibrary((s) => s.statusMessage)
  const [open, setOpen] = useState<Open>(null)
  const close = () => setOpen(null)
  // ?demo=1 (screenshots, "Try the sample"): the sample, editable, no sources, no Welcome, never saved.
  const [{ demo }] = useState(() => parseUrlParams(window.location.search))
  // The tour starts once, the first time a real library is open (not the demo; never over a modal: Tour waits).
  const sample = useSources((s) => s.sample)
  const loaded = tourReady({ hasSource, ready, sample, status })
  useEffect(() => {
    if (!loaded || demo) return
    const t = setTimeout(autoStartTour, TOUR_DELAY) // lets the first render settle; a library that goes away again cancels it
    return () => clearTimeout(t)
  }, [loaded, demo])

  useEffect(() => onWelcomeRequest(() => setOpen('welcome')), [])
  useEffect(() => {
    if (demo) useLibrary.getState().load(structuredClone(SAMPLE))
    else void boot()
  }, [demo])
  // ?demo=1&surface=<id>: screenshot tooling drives the demo into one screen (src/dev). Never without ?demo=1.
  useEffect(() => {
    const id = demo ? new URLSearchParams(window.location.search).get('surface') : null
    if (id) void import('./dev/run').then((m) => m.runSurface(id))
  }, [demo])
  // Every edit (and undo/redo) bumps rev: debounce a save. The demo sample never saves, until a real source is connected.
  const saves = !demo || hasSource
  useEffect(() => (saves ? useLibrary.subscribe((s, p) => s.rev !== p.rev && scheduleSave()) : undefined), [saves])

  // Surface what needs the user: first run, a conflict, a locked source. Not over another open dialog.
  const need: Open = !ready ? null : !hasSource ? 'welcome' : status === 'conflict' ? 'conflict' : status === 'locked' ? 'locked' : null
  const [seen, setSeen] = useState('')
  const key = `${need}:${message}`
  // Marked seen only once its dialog really opens, so a need that arrives behind another dialog still shows later.
  if (need && key !== seen && !open) {
    setSeen(key)
    setOpen(need)
  }
  // The source went away (welcome) or got resolved: drop dialogs that no longer apply.
  if (open === 'welcome' && hasSource) setOpen(null)

  useGoRoute(route, open !== null)
  // Locked and dismissed: the go-link can't be read, so offer the palette instead.
  const closeLocked = () => {
    close()
    if (route.kind === 'go' && useLibrary.getState().status === 'locked') goToPalette(route.q)
  }

  // `#/help` and unknown topics are the full page; a known topic is the docked panel over the library.
  const fullHelp = route.kind === 'help' && !HELP_TOPICS.some((t) => t.id === route.topic)
  const banner = useBanner(() => setOpen('welcome'), demo)
  const onStatus = (s: SaveStatus) => setOpen(!hasSource ? 'welcome' : s === 'conflict' ? 'conflict' : s === 'locked' ? 'locked' : 'sources')

  return (
    <>
      {route.kind === 'setup' ? <SetupPage /> : fullHelp ? <HelpPage topic={route.topic} /> : <Shell onSources={() => setOpen('sources')} onStatus={onStatus} banner={banner} />}
      {/* The add route waits behind Welcome / passphrase, and shows once the library is loaded. */}
      {route.kind === 'add' && ready && !open && status !== 'locked' && <AddFromPage key={JSON.stringify(route.draft)} draft={route.draft} onStart={() => setOpen('welcome')} onSources={() => setOpen('sources')} />}
      {open === 'welcome' && !fullHelp && <Welcome onClose={close} onImport={() => setOpen('import')} />}
      <SourceDialog open={open === 'sources'} onClose={close} />
      <ConflictDialog open={open === 'conflict' && status === 'conflict'} onClose={close} />
      <PassphraseDialog open={open === 'locked'} onClose={closeLocked} goQuery={route.kind === 'go' ? route.q : undefined} />
      <ImportDialog open={open === 'import'} onClose={close} fromWelcome />
    </>
  )
}
