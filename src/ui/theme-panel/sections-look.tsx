import { Check } from 'lucide-react'
import { useLibrary } from '../../store/library'
import { BUILTINS } from '../../theme/builtins'
import { setDeviceTheme } from '../../theme/device'
import type { Mode, ThemeSettings } from '../../theme/types'
import { parseUrlParams } from '../../urlParams'
import { ColorField, RangeField, Section, TextField, builtinOf, usePanel, useSet, type Scope } from './fields'
import { Tooltip } from '../tooltip/Tooltip'

const MODES: { value: Mode; label: string; title: string }[] = [
  { value: 'light', label: 'Light', title: 'Always light' },
  { value: 'dark', label: 'Dark', title: 'Always dark' },
  { value: 'system', label: 'System', title: 'Follow the system light or dark setting' },
]

export function ThemeSection({ device, onScope }: { device: ThemeSettings | null | undefined; onScope(s: Scope): void }) {
  const { scope, layer, resolved } = usePanel()
  const synced = useLibrary((s) => s.collection.settings.theme)
  const readOnly = useLibrary((s) => s.readOnly)
  const set = useSet()
  // The value this scope's layer gives (device falls back to the library), not what a higher layer forces.
  const below = scope === 'device' ? synced : {}
  const mode = layer.mode ?? below.mode ?? 'system'
  const base = builtinOf(layer.base ?? below.base, synced.presets)
  const hasDevice = !!device && Object.keys(device).length > 0
  const url = parseUrlParams(window.location.search).theme
  /** Why a choice here doesn't show: a higher layer (device over library, page address over both) sets it. */
  const shadow = (k: 'base' | 'mode') =>
    url?.[k] !== undefined ? 'Set by the page address' : scope === 'synced' && device?.[k] !== undefined ? 'This device overrides this (Reset this device)' : null
  return (
    <Section title="Theme & mode" open>
      <fieldset className="tp-seg">
        <legend>Apply changes to</legend>
        <Tooltip label={readOnly ? 'Read-only library: only this device can change' : 'Saved in your library, on every device'}>
          <label>
            <input type="radio" name="tp-scope" checked={scope === 'synced'} disabled={readOnly} onChange={() => onScope('synced')} />
            All devices
          </label>
        </Tooltip>
        <Tooltip label="Saved on this device only; it overrides the library here">
          <label>
            <input type="radio" name="tp-scope" checked={scope === 'device'} onChange={() => onScope('device')} />
            This device only
          </label>
        </Tooltip>
      </fieldset>
      {hasDevice && (
        <Tooltip label="Drop this device's override and use the library's theme">
          <button type="button" className="btn" onClick={() => void setDeviceTheme(null)}>
            Reset this device
          </button>
        </Tooltip>
      )}
      <fieldset className="tp-cards">
        <legend>Theme</legend>
        {Object.values(BUILTINS).map((t) => {
          const sw = t[resolved.mode]
          const on = base === t.id
          return (
            <Tooltip label={`Use ${t.name}`} key={t.id}>
              <label className="tp-card">
                <input type="radio" name="tp-theme" checked={on} onChange={() => set('base', t.id)} />
                <span className="tp-card-n">{t.name}</span>
                <span className="tp-mini" aria-hidden>
                  {[sw.bg, sw.fg, sw.accent].map((c, i) => (
                    <i key={i} style={{ background: c }} />
                  ))}
                </span>
                {on && <Check className="tp-card-ok" size={14} strokeWidth={2} aria-hidden />}
              </label>
            </Tooltip>
          )
        })}
      </fieldset>
      {shadow('base') && <p className="tp-note">{shadow('base')}</p>}
      <fieldset className="tp-seg">
        <legend>Mode</legend>
        {MODES.map((m) => (
          <Tooltip label={m.title} key={m.value}>
            <label>
              <input type="radio" name="tp-mode" checked={mode === m.value} onChange={() => set('mode', m.value)} />
              {m.label}
            </label>
          </Tooltip>
        ))}
      </fieldset>
      {shadow('mode') && <p className="tp-note">{shadow('mode')}</p>}
    </Section>
  )
}

export function ColorsSection({ both, onBoth }: { both: boolean; onBoth(b: boolean): void }) {
  const { resolved } = usePanel()
  const mode = resolved.mode === 'dark' ? 'Dark' : 'Light'
  return (
    <Section title="Colors">
      <Tooltip label={both ? 'Edits apply to light and dark' : `Edits apply to ${mode.toLowerCase()} mode only`}>
        <label className="tp-check">
          <input type="checkbox" checked={both} onChange={(e) => onBoth(e.target.checked)} />
          Both modes {!both && <span className="tp-note">(editing {mode.toLowerCase()})</span>}
        </label>
      </Tooltip>
      <ColorField label="Background" path="bg" />
      <ColorField label="Surface" path="surface" />
      <ColorField label="Text" path="fg" against="bg" />
      <ColorField label="Secondary text" path="fg2" against="bg" />
      <ColorField label="Muted text" path="fg3" against="bg" />
      <ColorField label="Accent" path="accent" />
      <ColorField label="Text on accent" path="onAccent" against="accent" />
      <ColorField label="Focus ring" path="focus" against="bg" min={3} />
      <ColorField label="Control border" path="line3" against="bg" min={3} />
      {[1, 2, 3, 4].map((n) => (
        <ColorField key={n} label={`Tag ${n}`} path={`tag${n}`} />
      ))}
    </Section>
  )
}

/** Families bundled with the app (self-hosted); any other name falls back to the system font if missing. */
const FAMILIES = [
  "'Manrope', system-ui, sans-serif",
  "'Archivo', system-ui, sans-serif",
  "'Archivo Black', system-ui, sans-serif",
  "'Rethink Sans', system-ui, sans-serif",
  "'Hanken Grotesk', system-ui, sans-serif",
  "'JetBrains Mono', ui-monospace, monospace",
  'system-ui, sans-serif',
  'ui-monospace, monospace',
]

export function TypeSection() {
  const tip = 'A CSS font list; pick a bundled family or type any installed one · Enter applies'
  return (
    <Section title="Type">
      <datalist id="tp-families">
        {FAMILIES.map((f) => (
          <option key={f} value={f} />
        ))}
      </datalist>
      <TextField label="Text font" path="tokens.sans" title={tip} list="tp-families" />
      <TextField label="Display font" path="tokens.display" title={tip} list="tp-families" />
      <TextField label="Mono font" path="tokens.mono" title={tip} list="tp-families" />
      <RangeField label="Font size" path="tokens.fontSize" min={11} max={18} step={1} unit="px" />
      <RangeField label="Font weight" path="tokens.weight" min={400} max={700} step={100} />
      <RangeField label="Letter spacing" path="tokens.tracking" min={-0.02} max={0.1} step={0.005} unit="em" />
    </Section>
  )
}
