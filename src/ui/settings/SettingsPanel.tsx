import { useId, useState } from 'react'
import { useLibrary } from '../../store/library'
import { useUi } from '../../store/ui'
import { useSources } from '../../storage/connect'
import { rememberView, VIEWS, isViewId } from '../../views/registry'
import type { Settings } from '../../model/types'
import { Dialog } from '../kit/Dialog'
import { Switch } from '../kit/Switch'
import { setAutoLookup, setTipsOff, useTips } from '../bookmarkletTips'
import { TypesEditor } from './TypesEditor'
import { TagsEditor } from './TagsEditor'
import { Section, useLockedWhy } from './Section'
import { useDraft } from './useDraft'
import { askBeforeOpen, setAskBeforeOpen } from '../openTabs'
import { Tooltip } from '../tooltip/Tooltip'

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
  const [ask, setAsk] = useState(askBeforeOpen) // device pref in localStorage, shared by two sections
  return (
    <Dialog open={open} title="Settings" onClose={close} wide>
      <div className="st">
        <General ask={ask} onAsk={(on) => (setAskBeforeOpen(on), setAsk(on))} />
        <Device />
        <TypesEditor />
        <TagsEditor />
        <Shortcuts />
      </div>
    </Dialog>
  )
}

function General({ ask, onAsk }: { ask: boolean; onAsk(on: boolean): void }) {
  const s = useLibrary((x) => x.collection.settings)
  // the demo (or no library yet) saves nothing: Autosave would promise what the banner says isn't happening (P2-101)
  const demo = useSources((x) => x.sample || !x.activeId)
  const edit = useLibrary((x) => x.edit)
  const why = useLockedWhy()
  const saveWhy = why || (demo ? 'Demo library: nothing is saved. Choose Get started to keep your links' : '')
  const id = useId()
  const tabs = useDraft(
    String(s.openTabsConfirmAbove),
    (v) => /^\d+$/.test(v) && +v >= 1 && +v <= 200,
    (v) => edit((d) => void (d.settings.openTabsConfirmAbove = +v)),
  )
  return (
    <Section title="General" id={`${id}-g`} why={why} help="sync-and-conflicts">
      <Switch
        label="Autosave"
        desc={demo && !why ? saveWhy : 'Save changes to your library as you make them'}
        checked={s.autosave && !demo}
        disabled={!!saveWhy}
        why={saveWhy}
        whyId={why ? `${id}-g-why` : undefined}
        onChange={(on) => edit((d) => void (d.settings.autosave = on))}
      />
      <div className="field">
        <label htmlFor={`${id}-i`}>Icon service</label>
        <Tooltip label={why ?? 'Choose where link icons come from'}>
          <select id={`${id}-i`} value={s.iconService} disabled={!!why} aria-describedby={`${id}-ih${why ? ` ${id}-g-why` : ''}`} onChange={(e) => edit((d) => void (d.settings.iconService = e.target.value as Icons))}>
            {ICONS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Tooltip>
        <small id={`${id}-ih`}>Direct asks each site for its own icon. DuckDuckGo or Google fetch icons through that service. None makes no icon requests.</small>
      </div>
      {/* the switch is this device's; the number below is the library's (P2-101: say so, beside each other) */}
      <Switch label="Ask before opening many tabs" desc="Open all asks first when a group has more links than the number below. On or off for this device only; the number is saved in your library" checked={ask} onChange={onAsk} />
      <div className="field">
        <label htmlFor={`${id}-t`}>Ask before opening more than this many tabs</label>
        <input id={`${id}-t`} inputMode="numeric" className="st-num" disabled={!!why || !ask} aria-invalid={tabs.bad} aria-describedby={`${id}-th${why ? ` ${id}-g-why` : ''}`} {...tabs.props} />
        <small id={`${id}-th`} className={tabs.bad ? 'st-err' : undefined} role={tabs.bad ? 'alert' : undefined}>
          {tabs.bad ? TABS_ERROR : ask ? 'Press Enter or leave the field to save' : 'Off on this device: turn on Ask before opening many tabs above'}
        </small>
      </div>
      <div className="field">
        <label htmlFor={`${id}-v`}>Default view</label>
        <Tooltip label={why ?? 'Choose the view this library opens in'}>
          <select id={`${id}-v`} value={isViewId(s.view) ? s.view : 'cards'} disabled={!!why} aria-describedby={why ? `${id}-g-why` : undefined} onChange={(e) => {
              const v = e.target.value
              if (isViewId(v)) edit((d) => rememberView(d, v))
            }}>
            {VIEWS.filter((v) => v.available).map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </Tooltip>
      </div>
    </Section>
  )
}

function Device() {
  const off = useTips((s) => s.off)
  const noLookup = useTips((s) => s.noLookup)
  const id = useId()
  return (
    <Section title="This device" id={id} help="privacy-security">
      <p className="st-note">These stay on this device and are never saved to your library.</p>
      <Switch label="Bookmarklet tips" desc="Reminders about the Save to Linkr bookmarklet" checked={!off} onChange={(on) => setTipsOff(!on)} />
      <Switch label="Look up page titles automatically" desc="When you add a link, Linkr asks its site for the page's title and description" checked={!noLookup} onChange={setAutoLookup} />
    </Section>
  )
}

function Shortcuts() {
  const id = useId()
  return (
    <Section title="Shortcuts" id={id} help="keyboard-shortcuts">
      <Tooltip label="See and change every shortcut">
        <button
          type="button"
          className="btn"
          onClick={() => useUi.getState().openDialog('keyboard')}
        >
          Keyboard shortcuts
        </button>
      </Tooltip>
    </Section>
  )
}
