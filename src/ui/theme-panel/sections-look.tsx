import { useId, useState } from 'react'
import { Check } from 'lucide-react'
import { useLibrary } from '../../store/library'
import { BUILTINS } from '../../theme/builtins'
import { setDeviceTheme } from '../../theme/device'
import type { Mode, ThemeSettings } from '../../theme/types'
import { parseUrlParams } from '../../urlParams'
import { dropUrlTheme, useUrlTheme } from '../../theme/useTheme'
import { ColorField, CommitText, RangeField, Row, Section, builtinOf, effective, usePanel, useSet, type Scope } from './fields'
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
  const dropped = useUrlTheme((s) => s.dropped)
  const url = dropped ? null : parseUrlParams(window.location.search).theme
  // The page address wins over both layers: show what it sets, and how to drop it.
  const urlBase = url?.base && Object.hasOwn(BUILTINS, url.base) ? url.base : undefined
  const urlMode = MODES.find((m) => m.value === url?.mode)?.value
  const shownBase = urlBase ?? base
  const shownMode = urlMode ?? mode
  const urlQuery = [urlBase && `theme=${urlBase}`, urlMode && `mode=${urlMode}`].filter(Boolean).join('&')
  /** Why a choice here doesn't show: this device's override, under the library scope. */
  const shadow = (k: 'base' | 'mode') => (scope === 'synced' && device?.[k] !== undefined && !(k === 'base' ? urlBase : urlMode) ? 'This device overrides this (Reset this device)' : null)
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
          const on = shownBase === t.id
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
      {urlQuery && (
        <div className="tp-stack">
          <p className="tp-hint">{`This page's address (?${urlQuery}) overrides your choice`}</p>
          <Tooltip label="Drop the theme from the address and use your saved one">
            <button type="button" className="btn" onClick={dropUrlTheme}>
              Use my saved theme
            </button>
          </Tooltip>
        </div>
      )}
      <fieldset className="tp-seg">
        <legend>Mode</legend>
        {MODES.map((m) => (
          <Tooltip label={m.title} key={m.value}>
            <label>
              <input type="radio" name="tp-mode" checked={shownMode === m.value} onChange={() => set('mode', m.value)} />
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
  const id = useId()
  const mode = resolved.mode === 'dark' ? 'Dark' : 'Light'
  return (
    <Section title="Colors">
      <div>
        <Tooltip label={both ? 'Edits apply to light and dark' : `Edits apply to ${mode.toLowerCase()} mode only`}>
          <label className="tp-check">
            <input type="checkbox" checked={both} onChange={(e) => onBoth(e.target.checked)} aria-describedby={`${id}-both`} />
            Both modes
          </label>
        </Tooltip>
        <p className="tp-hint" id={`${id}-both`}>{`On: your edits change light and dark. Off: your edits change ${mode.toLowerCase()} mode only`}</p>
      </div>
      <ColorField label="Background" path="bg" desc="The page behind everything" />
      <ColorField label="Surface" path="surface" desc="Cards, panels and dialogs" />
      <ColorField label="Text" path="fg" against="bg" desc="Titles and body text" />
      <ColorField label="Secondary text" path="fg2" against="bg" desc="Labels, addresses and descriptions" />
      <ColorField label="Muted text" path="fg3" against="bg" desc="Hints, counts and placeholders" />
      <ColorField label="Accent" path="accent" desc="Selection, the current group and highlights" />
      <ColorField label="Text on accent" path="onAccent" against="accent" desc="Text and icons on accent-colored fills" />
      <ColorField label="Focus ring" path="focus" against="bg" min={3} desc="The outline around the focused control" />
      <ColorField label="Control border" path="line3" against="bg" min={3} desc="Borders of fields, buttons and checkboxes" />
      {[1, 2, 3, 4].map((n) => (
        <ColorField key={n} label={`Tag ${n}`} path={`tag${n}`} desc={`Tag color ${n} of 4, for tags without a color of their own`} />
      ))}
    </Section>
  )
}

/** Families bundled with the app (self-hosted), by name; any other installed font goes through Other font…. */
const FONTS: [name: string, stack: string][] = [
  ['Manrope', "'Manrope', system-ui, sans-serif"],
  ['Archivo', "'Archivo', system-ui, sans-serif"],
  ['Archivo Black', "'Archivo Black', system-ui, sans-serif"],
  ['Rethink Sans', "'Rethink Sans', system-ui, sans-serif"],
  ['Hanken Grotesk', "'Hanken Grotesk', system-ui, sans-serif"],
  ['JetBrains Mono', "'JetBrains Mono', ui-monospace, monospace"],
  ['System', 'system-ui, sans-serif'],
  ['System mono', 'ui-monospace, monospace'],
]
const OTHER = 'other'
const SYSTEM: Record<string, string> = { 'system-ui': 'System', 'ui-monospace': 'System mono' }
/** The bundled font a stack starts with, if any. */
const fontOf = (stack: string) => {
  const first = stack.split(',')[0].trim().replace(/^['"]|['"]$/g, '')
  return FONTS.find(([n]) => n === (SYSTEM[first] ?? first))
}

/** R22: a select of bundled fonts plus System; Other font… takes any installed font's name. */
function FontField({ label, path, desc }: { label: string; path: string; desc: string }) {
  const { resolved } = usePanel()
  const set = useSet()
  const id = useId()
  const value = String(effective(resolved, path) ?? '')
  const known = fontOf(value)
  const [other, setOther] = useState(false)
  const sel = known && !other ? known[0] : OTHER
  return (
    <Row label={label} path={path} id={id} desc={desc}>
      <Tooltip label={`${label}: a font bundled with Linkr, System, or any font installed here`}>
        <select
          id={id}
          value={sel}
          aria-describedby={`${id}-d`}
          onChange={(e) => {
            const f = FONTS.find(([n]) => n === e.target.value)
            setOther(!f)
            if (f) set(path, f[1])
          }}
        >
          {FONTS.map(([n]) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
          <option value={OTHER}>Other font…</option>
        </select>
      </Tooltip>
      {sel === OTHER && (
        <CommitText value={known ? '' : value} label={`${label} name`} title="The name of a font installed on this device · Enter or leave the field to apply" placeholder="Font name" onCommit={(v) => set(path, v)} />
      )}
    </Row>
  )
}

export function TypeSection() {
  return (
    <Section title="Type">
      <FontField label="Text font" path="tokens.sans" desc="Body text, labels and fields" />
      <FontField label="Display font" path="tokens.display" desc="Group titles and headings" />
      <FontField label="Mono font" path="tokens.mono" desc="Shortnames, addresses and code" />
      <RangeField label="Font size" path="tokens.fontSize" min={11} max={18} step={1} unit="px" />
      <RangeField label="Font weight" path="tokens.weight" min={400} max={700} step={100} />
      <RangeField label="Letter spacing" path="tokens.tracking" min={-0.02} max={0.1} step={0.005} unit="em" />
    </Section>
  )
}
