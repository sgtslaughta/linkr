import { WATCH_CHOICES } from '../../storage/syncPrefs'
import type { SyncSettings } from '../../storage/types'
import { Segmented } from '../kit/Choice'
import { comboText } from '../../help/tips'
import { Switch } from '../kit/Switch'
import { WATCH_LABEL } from './kinds'

export type SyncValue = Required<SyncSettings>
export const SYNC_DEFAULTS: SyncValue = { autosave: true, watch: 30 }
export const withDefaults = (s?: SyncSettings): SyncValue => ({ ...SYNC_DEFAULTS, ...s })

/** Autosave switch and the watch interval. `readOnly` → nothing is saved on its own. */
export function SyncControls({ value, onChange, readOnly }: { value: SyncValue; onChange(v: SyncValue): void; readOnly?: boolean }) {
  return (
    <div className="stack">
      <Switch
        label="Save changes automatically"
        desc={value.autosave && !readOnly ? 'Each change is saved a moment after you make it.' : `Save with ${comboText('mod+s')} or the save button.`}
        checked={value.autosave && !readOnly}
        disabled={readOnly}
        why={readOnly ? 'Read-only library: Save a copy… to edit' : undefined}
        onChange={(autosave) => onChange({ ...value, autosave })}
      />
      <div className="field">
        <span className="lbl-like">Watch for outside changes</span>
        <Segmented
          label="Watch for outside changes"
          value={value.watch}
          onChange={(watch) => onChange({ ...value, watch })}
          options={WATCH_CHOICES.map((w) => ({ value: w, label: WATCH_LABEL[w], title: w ? `Check for changes from other devices every ${WATCH_LABEL[w]}` : 'Only check when you open or switch to it' }))}
        />
        <small>Picks up edits from other devices while this tab is open.</small>
      </div>
    </div>
  )
}
