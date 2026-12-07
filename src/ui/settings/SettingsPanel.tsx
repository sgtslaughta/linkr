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

/** Opened from `#/settings/<section>`: leave the hash as it was before, without a history entry. */
function dropHash() {
  if (!location.hash.startsWith('#/settings')) return
  history.replaceState(null, '', location.pathname + location.search)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** `#/settings/<section>` opens Settings there; leaving that hash (browser Back) closes it, and closing it drops the hash. */
function useSettingsRoute(open: boolean) {
  const shown = useRef(open)
  useEffect(() => {
    if (shown.current && !open) dropHash() // however it closed: Close, Esc, a dialog it opened, the tour
    shown.current = open
  }, [open])
  const route = useRoute()
  const linked = route.kind === 'settings' ? route.section : null
  const was = useRef<string | null>(null)
  useEffect(() => {
    const ui = useUi.getState()
    if (linked !== null) ui.openDialog('settings', isSectionId(linked) ? linked : undefined)
    else if (was.current !== null && ui.dialog?.id === 'settings') ui.closeDialog()
    was.current = linked
  }, [linked])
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
  // Each opening starts on the section it asked for (palette, deep link), else General
  if (dialog !== seen) {
    setSeen(dialog)
    if (open) {
      const arg = isSectionId(dialog.arg) ? dialog.arg : null
      setSection(arg ?? 'general')
      setInside(!!arg)
    }
  }
  const close = () => useUi.getState().closeDialog()
  const src = useSourcesView('list', close)
  useSettingsRoute(open)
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

  // Leaving Storage mid-setup asks first, as closing the Sources dialog does
  const pick = (s: SectionId, enter: boolean, focus?: 'tab') => {
    const go = () => {
      setSection(s)
      if (enter && phone()) {
        setInside(true)
        focusNext.current = 'back'
      } else if (focus) focusNext.current = focus
    }
    if (section === 'storage' && s !== 'storage') src.leave(go)
    else go()
  }
  const onNavKey = (e: KeyboardEvent) => {
    const i = SECTIONS.findIndex((s) => s.id === section)
    const n = SECTIONS.length
    const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    pick(SECTIONS[(to + n) % n].id, false, 'tab')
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
