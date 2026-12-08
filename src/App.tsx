import { useEffect, useState } from 'react'
import { useRoute } from './app/route'
import { boot, useSources } from './storage/connect'
import { scheduleSave } from './storage/sync'
import { useLibrary, type SaveStatus } from './store/library'
import { AddFromPage } from './ui/AddFromPage'
import { Banner } from './ui/Banner'
import { ConflictDialog } from './ui/ConflictDialog'
import { ImportDialog } from './ui/ImportDialog'
import { PassphraseDialog } from './ui/PassphraseDialog'
import { HelpPage } from './ui/HelpPage'
import { HELP_TOPICS } from './help/topics'
import { SetupPage } from './ui/SetupPage'
import { Shell } from './ui/Shell'
import { SourceDialog } from './ui/SourceDialog'
import { goToPalette, useGoRoute } from './ui/useGoRoute'
import { Welcome } from './ui/Welcome'
import { onWelcomeRequest } from './ui/welcomeRequest'
import { autoStartTour, tourReady } from './ui/tour/tourStore'
import { SAMPLE } from './sample'
import { parseUrlParams } from './urlParams'

const TOUR_DELAY = 400

type Open = 'welcome' | 'sources' | 'save-copy' | 'conflict' | 'locked' | 'import' | null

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
  const adding = route.kind === 'add'
  const loaded = tourReady({ hasSource, ready, sample, status })
  useEffect(() => {
    if (!loaded || demo || adding) return // not over the bookmarklet's Save this page form
    const t = setTimeout(autoStartTour, TOUR_DELAY) // lets the first render settle; a library that goes away again cancels it
    return () => clearTimeout(t)
  }, [loaded, demo, adding])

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

  // `#/help`, `#/help/<id>?page` and unknown topics are the full page; a bare known topic is the docked panel over the library.
  const fullHelp = route.kind === 'help' && (!!route.page || !HELP_TOPICS.some((t) => t.id === route.topic))
  const banner = <Banner demo={demo} onUnlock={() => setOpen('locked')} onSources={() => setOpen('sources')} onSaveCopy={() => setOpen('save-copy')} />
  const onStatus = (s: SaveStatus) => setOpen(!hasSource ? 'welcome' : s === 'conflict' ? 'conflict' : s === 'locked' ? 'locked' : 'sources')

  return (
    <>
      {route.kind === 'setup' ? <SetupPage /> : fullHelp ? <HelpPage topic={route.topic} /> : <Shell onSources={() => setOpen('sources')} onStatus={onStatus} banner={banner} />}
      {/* The add route waits behind Welcome / passphrase, and shows once the library is loaded. */}
      {route.kind === 'add' && ready && !open && status !== 'locked' && <AddFromPage key={JSON.stringify(route.draft)} draft={route.draft} onStart={() => setOpen('welcome')} onSources={() => setOpen('sources')} />}
      {open === 'welcome' && !fullHelp && <Welcome onClose={close} onImport={() => setOpen('import')} viaBookmarklet={route.kind === 'add' && !!route.draft.bookmarklet} />}
      <SourceDialog key={open === 'save-copy' ? 'add' : 'list'} open={open === 'sources' || open === 'save-copy'} start={open === 'save-copy' ? 'add' : 'list'} onClose={close} />
      <ConflictDialog open={open === 'conflict' && status === 'conflict'} onClose={close} />
      <PassphraseDialog open={open === 'locked'} onClose={closeLocked} goQuery={route.kind === 'go' ? route.q : undefined} />
      <ImportDialog open={open === 'import'} onClose={close} fromWelcome />
    </>
  )
}
