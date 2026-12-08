import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useUi } from '../../store/ui'
import { useRoute } from '../../app/route'
import { useShortcuts } from '../../keys/useShortcuts'
import { Dialog } from '../kit/Dialog'
import { askBeforeOpen, setAskBeforeOpen } from '../openTabs'
import { Tooltip } from '../tooltip/Tooltip'
import { useSourcesView } from '../sources/useSourcesView'
import { TypesEditor } from './TypesEditor'
import { TagsEditor } from './TagsEditor'
import { Device, General, ImportExport, Shortcuts } from './sections-basic'
import { AppearanceSection, StorageSection } from './sections-shared'
import { SECTIONS, isSectionId, type SectionId } from './sections'

export { TABS_ERROR } from './sections-basic'

/** Keep in step with the phone breakpoint in settings.css: the nav is a list, a chosen section replaces it. */
const PHONE = '(max-width: 767px)'
const phone = () => !!window.matchMedia?.(PHONE).matches

/** Close after `#/settings/<section>`: in-app links pushed `pushed` entries, so step back over all of them (no dead
 *  entry for Back); a page opened on it has nothing to go back to, so the hash is replaced. */
function dropHash(pushed: number) {
  if (!location.hash.startsWith('#/settings')) return
  if (pushed > 0) return history.go(-pushed)
  history.replaceState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/**
 * `#/settings/<section>` opens Settings there; leaving that hash (browser Back) asks Settings to close (`requestClose`:
 * a wizard holding input asks first); closing Settings by any path drops the hash, and `onClosed` runs.
 */
function useSettingsRoute(open: boolean, requestClose: () => void, onClosed: () => void) {
  const latest = useRef({ requestClose, onClosed })
  useEffect(() => {
    latest.current = { requestClose, onClosed }
  })
  const route = useRoute()
  const linked = route.kind === 'settings' ? route.section : null
  const was = useRef<string | null | undefined>(undefined) // undefined: the first route, the page's own address
  const pushed = useRef(0)
  const landed = useRef(false)
  useEffect(() => {
    const ui = useUi.getState()
    if (linked !== null) {
      if (was.current === undefined) landed.current = true // the page's own address: nothing to step back to
      else if (!landed.current && was.current !== linked) pushed.current++ // reached in the app: an entry of its own
      ui.openDialog('settings', isSectionId(linked) ? linked : undefined)
    } else if (was.current && ui.dialog?.id === 'settings') {
      pushed.current = 0 // Back already left the entry
      latest.current.requestClose()
    }
    was.current = linked
  }, [linked])
  const shown = useRef(open)
  useEffect(() => {
    if (shown.current && !open) {
      latest.current.onClosed()
      dropHash(pushed.current) // however it closed: Close, Esc, a dialog it opened, the tour
      pushed.current = 0
      landed.current = false
    }
    shown.current = open
  }, [open])
}

/**
 * Settings: one dialog, a section nav (vertical tabs; on phones a list that a chosen section replaces, with Back),
 * and each section's own content. Opened through useUi ('settings', optional section id), Ctrl+, or `#/settings/<id>`.
 */
export function SettingsPanel() {
  const dialog = useUi((s) => s.dialog)
  const open = dialog?.id === 'settings'
  const [ask, setAsk] = useState(askBeforeOpen) // device pref in localStorage
  const [section, setSection] = useState<SectionId>('general')
  const [inside, setInside] = useState(false) // phones: a section is shown instead of the list
  const [seen, setSeen] = useState(dialog)
  // Each opening starts on the section it asked for (palette, deep link), else General; a new ask while open: below
  if (dialog !== seen) {
    setSeen(dialog)
    if (open && seen?.id !== 'settings') {
      const arg = isSectionId(dialog.arg) ? dialog.arg : null
      setSection(arg ?? 'general')
      setInside(!!arg)
    }
  }
  const close = () => useUi.getState().closeDialog()
  const src = useSourcesView('list', close)
  useSettingsRoute(open, src.requestClose, src.reset) // closed some other way: no wizard state outlives Settings
  useShortcuts({ settings: () => useUi.getState().openDialog('settings') })

  const uid = useId()
  const tabId = (s: SectionId) => `${uid}-t-${s}`
  const back = useRef<HTMLButtonElement>(null)
  const focusNext = useRef<'back' | 'tab' | null>(null)
  useEffect(() => {
    const f = focusNext.current
    focusNext.current = null
    if (f === 'back') back.current?.focus()
    else if (f === 'tab') document.getElementById(tabId(section))?.focus()
  })

  // Leaving Storage mid-setup asks first, as closing the Sources dialog does. Focus goes to the selected tab first,
  // so Cancel on that question returns it there (never to a tab that isn't selected).
  const pick = (s: SectionId, enter: boolean) => {
    const go = () => {
      setSection(s)
      const into = enter && phone()
      if (into) setInside(true)
      focusNext.current = into ? 'back' : 'tab'
    }
    if (section !== 'storage' || s === 'storage') return go()
    document.getElementById(tabId(section))?.focus()
    src.leave(go)
  }
  // A section asked for while Settings is open (a deep link, the palette): the same way as a click
  const asked = useRef(dialog)
  useEffect(() => {
    const was = asked.current
    asked.current = dialog
    if (open && was?.id === 'settings' && was !== dialog) pick(isSectionId(dialog.arg) ? dialog.arg : 'general', isSectionId(dialog.arg))
  })
  const onNavKey = (e: KeyboardEvent) => {
    const tabs = SECTIONS.map((s) => document.getElementById(tabId(s.id)))
    const i = tabs.indexOf(e.target as HTMLElement)
    const n = SECTIONS.length
    const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[e.key]
    if (i < 0 || to === undefined) return
    e.preventDefault()
    // Phones show the list alone: arrows move along it, Enter opens a section (nothing is selected out of sight)
    if (phone()) tabs[(to + n) % n]?.focus()
    else pick(SECTIONS[(to + n) % n].id, false)
  }
  const toList = () => ((focusNext.current = 'tab'), setInside(false))

  const plain = section !== 'appearance' && section !== 'storage' // their own controls bring their own field styles
  return (
    <>
      <Dialog
        open={open}
        title="Settings"
        onClose={src.requestClose}
        wide
        className="settings-modal"
        initialFocus={(d) => (inside && phone() ? d.querySelector<HTMLElement>('.st-back') : null)}
      >
        <div className={`stx${inside ? ' in' : ''}`}>
          <div role="tablist" aria-orientation="vertical" aria-label="Settings sections" className="st-nav" onKeyDown={onNavKey}>
            {SECTIONS.map((s) => (
              <Tooltip key={s.id} label={s.tip} side="right">
                <button
                  type="button"
                  role="tab"
                  id={tabId(s.id)}
                  className="st-tab"
                  aria-selected={s.id === section}
                  aria-controls={`${uid}-p`}
                  tabIndex={s.id === section ? 0 : -1}
                  onClick={() => pick(s.id, true)}
                >
                  {s.label}
                </button>
              </Tooltip>
            ))}
          </div>
          <div role="tabpanel" id={`${uid}-p`} aria-labelledby={tabId(section)} className={`st-panel${plain ? ' st' : ''}`}>
            <Tooltip label="Back to the list of settings">
              <button ref={back} type="button" className="btn wz-back st-back" onClick={toList}>
                <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />
                All settings
              </button>
            </Tooltip>
            {section === 'general' && <General ask={ask} onAsk={(on) => (setAskBeforeOpen(on), setAsk(on))} />}
            {section === 'appearance' && <AppearanceSection />}
            {section === 'storage' && <StorageSection title={src.title} listing={src.listing}>{src.body}</StorageSection>}
            {section === 'shortcuts' && <Shortcuts />}
            {section === 'tags' && <TagsEditor />}
            {section === 'types' && <TypesEditor />}
            {section === 'device' && <Device />}
            {section === 'import-export' && <ImportExport />}
          </div>
        </div>
      </Dialog>
      {src.confirm}
    </>
  )
}
