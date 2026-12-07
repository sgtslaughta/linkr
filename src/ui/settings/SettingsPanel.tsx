import { useId, useState } from 'react'
import { useLibrary } from '../../store/library'
import { useUi } from '../../store/ui'
import { rememberView, VIEWS, isViewId } from '../../views/registry'
import type { Settings } from '../../model/types'
import { Dialog } from '../kit/Dialog'
import { Switch } from '../kit/Switch'
import { setAutoLookup, setTipsOff, useTips } from '../bookmarkletTips'
import { readOnlyWhy } from '../useExternalDrop'
import { TypesEditor } from './TypesEditor'
import { TagsEditor } from './TagsEditor'

export const TABS_ERROR = 'Use a number from 1 to 200'
type Icons = Settings['iconService']
const ICONS: [Icons, string][] = [
  ['direct', 'Direct (each site’s own icon)'],
  ['duckduckgo', 'DuckDuckGo'],
  ['google', 'Google'],
  ['none', 'None'],
]

/** Settings dialog: collection options (synced), types, tags and this device's options. Opened through useUi. */
export function SettingsPanel() {
  const open = useUi((s) => s.dialog?.id === 'settings')
  const close = useUi((s) => s.closeDialog)
  return (
    <Dialog open={open} title="Settings" onClose={close} wide>
      <div className="st">
        <General />
        <Device />
        <TypesEditor />
        <TagsEditor />
        <Shortcuts />
      </div>
    </Dialog>
  )
}

/** Why collection settings can't be changed, or '' when they can. */
export function useLockedWhy(): string {
  const readOnly = useLibrary((s) => s.readOnly)
  return readOnly ? readOnlyWhy() : ''
}

export function Section({ title, id, why, children }: { title: string; id: string; why?: string; children: React.ReactNode }) {
  return (
    <section className="st-sec" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {why && <p className="st-note">{why}</p>}
      {children}
    </section>
  )
}

function General() {
  const s = useLibrary((x) => x.collection.settings)
  const edit = useLibrary((x) => x.edit)
  const why = useLockedWhy()
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? String(s.openTabsConfirmAbove)
  const bad = draft !== null && !(/^\d+$/.test(draft) && +draft >= 1 && +draft <= 200)
  const onTabs = (v: string) => {
    setDraft(v)
    if (/^\d+$/.test(v) && +v >= 1 && +v <= 200) edit((d) => void (d.settings.openTabsConfirmAbove = +v))
  }
  return (
    <Section title="General" id={`${id}-g`} why={why}>
      <Switch
        label="Autosave"
        desc="Write changes to the file as you make them"
        checked={s.autosave}
        disabled={!!why}
        onChange={(on) => edit((d) => void (d.settings.autosave = on))}
      />
      <div className="field">
        <label htmlFor={`${id}-i`}>Icon service</label>
        <select id={`${id}-i`} value={s.iconService} disabled={!!why} aria-describedby={`${id}-ih`} onChange={(e) => edit((d) => void (d.settings.iconService = e.target.value as Icons))}>
          {ICONS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <small id={`${id}-ih`}>Direct asks each site for its own icon. DuckDuckGo or Google fetch icons through that service. None makes no icon requests.</small>
      </div>
      <div className="field">
        <label htmlFor={`${id}-t`}>Ask before opening more than this many tabs</label>
        <input id={`${id}-t`} inputMode="numeric" className="st-num" value={shown} disabled={!!why} aria-invalid={bad} aria-describedby={bad ? `${id}-te` : undefined} onChange={(e) => onTabs(e.target.value)} onBlur={() => setDraft(null)} />
        {bad && (
          <small id={`${id}-te`} className="st-err" role="alert">
            {TABS_ERROR}
          </small>
        )}
      </div>
      <div className="field">
        <label htmlFor={`${id}-v`}>Default view</label>
        <select id={`${id}-v`} value={isViewId(s.view) ? s.view : 'cards'} disabled={!!why} onChange={(e) => {
            const v = e.target.value
            if (isViewId(v)) edit((d) => rememberView(d, v))
          }}>
          {VIEWS.filter((v) => v.available).map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
      </div>
    </Section>
  )
}

function Device() {
  const off = useTips((s) => s.off)
  const noLookup = useTips((s) => s.noLookup)
  const id = useId()
  return (
    <Section title="This device" id={id}>
      <p className="st-note">These stay on this device and are never saved to your library.</p>
      <Switch label="Bookmarklet tips" desc="Reminders about the Save to Linkr bookmarklet" checked={!off} onChange={(on) => setTipsOff(!on)} />
      <Switch label="Look up page titles automatically" desc="A link you type or paste has its own site asked for its title and description" checked={!noLookup} onChange={setAutoLookup} />
    </Section>
  )
}

function Shortcuts() {
  const id = useId()
  return (
    <Section title="Shortcuts" id={id}>
      <button
        type="button"
        className="btn"
        title="See and change every shortcut"
        onClick={() => {
          useUi.getState().closeDialog()
          useUi.getState().openHelp('keyboard-shortcuts')
        }}
      >
        Keyboard shortcuts
      </button>
    </Section>
  )
}
