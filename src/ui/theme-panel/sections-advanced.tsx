import { useId, useState } from 'react'
import { useLibrary } from '../../store/library'
import { setDeviceTheme } from '../../theme/device'
import { setThemeField } from '../../theme/edit'
import { applyPreset, makePreset, presetFromYaml, presetToYaml } from '../../theme/presets'
import type { Preset, ThemeSettings } from '../../theme/types'
import { sanitizeCss } from '../../theme/customCss'
import { allowCollectionCss, allowOwnCss, useCssGate, useCustomCssProblems } from '../CustomCssStyle'
import { toast } from '../kit/toast'
import { ChoiceField, RangeField, Section, TextField, builtinOf, usePanel } from './fields'
import { Tooltip } from '../tooltip/Tooltip'
import { useReadOnlyWhy } from '../readOnly'
import { HelpLink } from '../help/HelpLink'
import { gate as gated } from '../kit/gate'

const opts = (...vals: string[]) => vals.map((value) => ({ value, label: value.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) }))
// The stored value keeps its spelling (schema); the label is US English (R9).
const TAG_STYLES = [{ value: 'chip', label: 'Chip' }, { value: 'colour-strip', label: 'Color strip' }]

/** The theme's signature parts (settings.theme.slots). */
export function SlotsSection() {
  const { resolved } = usePanel()
  return (
    <Section title="Theme details">
      <ChoiceField label="Group header" path="slots.header" options={opts('plain', 'monumental-count', 'sign-band', 'header-plane')} desc="How the group title and its link count are shown" />
      <ChoiceField label="Shortname style" path="slots.shortname" options={opts('pill', 'catalog-number', 'gate-code')} desc="How shortnames look on cards and rows" />
      <TextField label="Shortname prefix" path="slots.shortPrefix" maxLength={8} title="Up to 8 characters before each shortname · Enter or leave the field to apply" desc="Shown before each shortname, such as KB-; empty by default" />
      <ChoiceField label="Background grid" path="slots.grid" options={opts('none', 'faint', 'visible')} desc="Grid lines behind the links" />
      <RangeField label="Grid cell" path="slots.gridCell" min={12} max={48} step={1} unit="px" disabled={resolved.slots.grid === 'none'} desc={resolved.slots.grid === 'none' ? 'Turn on Background grid to use this' : 'The size of one grid square'} />
      <ChoiceField label="Tag style" path="slots.tags" options={TAG_STYLES} desc="Named chips, or a thin color strip" />
      <ChoiceField label="Link icons" path="slots.icons" options={opts('favicon', 'pictogram')} desc="Each site's own icon, or a simple pictogram" />
      <ChoiceField label="Accent use" path="slots.accentRule" options={[{ value: 'everywhere', label: 'Everywhere' }, { value: 'active-path-only', label: 'Active path only' }]} desc="Where the accent color shows: everywhere, or only on the current group's path" />
      <ChoiceField label="Texture" path="slots.texture" options={[{ value: 'none', label: 'None' }, { value: 'topo', label: 'Contour lines' }]} desc="A faint pattern behind the links" />
      <ChoiceField label="Title motion" path="slots.titleMotion" options={[{ value: 'none', label: 'None' }, { value: 'rise', label: 'Rise' }, { value: 'stamp', label: 'Stamp' }, { value: 'type', label: 'Type' }, { value: 'flap', label: 'Flap' }]} desc="How the group title moves in when you open a group" />
    </Section>
  )
}

function download(p: Preset) {
  const url = URL.createObjectURL(new Blob([presetToYaml(p)], { type: 'application/yaml' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${p.name.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'preset'}.linkr-theme.yaml`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url))
}

const MAPS = ['tokens', 'light', 'dark', 'slots', 'layout'] as const
/** `top` over `under`, as resolve layers them (maps merge key by key). */
function overlay(under: ThemeSettings, top: ThemeSettings): ThemeSettings {
  const out: ThemeSettings = { ...under, ...top }
  for (const k of MAPS) if (under[k] || top[k]) Object.assign(out, { [k]: { ...under[k], ...top[k] } })
  return out
}

const addPreset = (p: Preset) =>
  useLibrary.getState().edit((d) => void (d.settings.theme.presets = [...(d.settings.theme.presets ?? []), p]))

export function PresetsSection() {
  const { scope, layer } = usePanel()
  const synced = useLibrary((s) => s.collection.settings.theme)
  const readOnly = useLibrary((s) => s.readOnly)
  const [name, setName] = useState('')
  const [paste, setPaste] = useState('')
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  const id = useId()
  const edit = useLibrary.getState().edit

  const apply = (p: Preset) => {
    if (scope === 'synced') return edit((d) => applyPreset(d, p))
    const theme = structuredClone(p.theme)
    delete theme.customCss // custom CSS is library-only
    void setDeviceTheme({ ...theme, base: p.id, ...(layer.mode ? { mode: layer.mode } : {}) })
  }
  const save = () => {
    // What this scope shows: the library alone, or the library under this device's override.
    const current = scope === 'device' ? overlay(synced, layer) : synced
    const p = makePreset(current, builtinOf(current.base, synced.presets), name.trim())
    addPreset(p)
    setName('')
    setNote({ text: `Saved “${p.name}”`, bad: false })
  }
  const importText = (text: string) => {
    const r = presetFromYaml(text)
    if (!r.ok) return setNote({ text: r.error, bad: true })
    addPreset(r.preset)
    setPaste('')
    setNote({ text: [`Imported “${r.preset.name}”.`, ...(r.hadCss ? ['Its custom CSS was left out.'] : []), ...r.issues].join(' '), bad: false })
  }
  const remove = (p: Preset) => edit((d) => void (d.settings.theme.presets = d.settings.theme.presets?.filter((x) => x.id !== p.id)))
  const row = (p: Preset) => (
    <li key={p.id}>
      <span className="tp-pname">{p.name}</span>
      {(layer.base ?? synced.base) === p.id && <span className="tp-active">Active</span>}
      <Tooltip label={`Use ${p.name} (Undo restores the current theme)`}>
        <button type="button" className="btn" {...gated(scope === 'synced' && readOnly, () => apply(p))} aria-label={`Apply preset ${p.name}`}>
          Apply
        </button>
      </Tooltip>
      <Tooltip label="Download as a .linkr-theme.yaml file">
        <button type="button" className="btn" onClick={() => download(p)} aria-label={`Export preset ${p.name}`}>
          Export
        </button>
      </Tooltip>
      <Tooltip label="Delete this preset from your library">
        <button type="button" className="btn" {...gated(readOnly, () => remove(p))} aria-label={`Delete preset ${p.name}`}>
          Delete
        </button>
      </Tooltip>
    </li>
  )
  return (
    <Section title="Presets">
      <p className="tp-hint">A preset saves a theme plus your changes, so you can switch back to it or share it as a file</p>
      {(synced.presets ?? []).length > 0 && <ul className="tp-presets">{(synced.presets ?? []).map(row)}</ul>}
      <div className="tp-inline">
        <Tooltip label="A name for the current look">
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Preset name" placeholder="Preset name" />
        </Tooltip>
        <Tooltip label="Save the current look as a preset in your library">
          <button type="button" className="btn" {...gated(!name.trim() || readOnly, save)} aria-label="Save current as preset">
            Save current as…
          </button>
        </Tooltip>
      </div>
      <label htmlFor={`${id}-y`} className="tp-label">Paste a preset's YAML</label>
      <Tooltip label="Paste a preset's YAML here">
        <textarea id={`${id}-y`} className="tp-css code" rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} spellCheck={false} placeholder={'name: …\ntheme:\n  base: index-grid'} />
      </Tooltip>
      <div className="tp-inline">
        <Tooltip label="Add the pasted preset to your library">
          <button type="button" className="btn" {...gated(!paste.trim() || readOnly, () => importText(paste))} aria-label="Import pasted preset">
            Import pasted
          </button>
        </Tooltip>
        <Tooltip label="Add a preset from a .linkr-theme.yaml file">
          <label className="btn">
            Import file…
            <Tooltip label="Add a preset from a .linkr-theme.yaml file">
              <input
                type="file"
                className="sr-only"
                accept=".yaml,.yml,text/yaml,application/yaml"
                disabled={readOnly}
                aria-label="Import preset file"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) void f.text().then(importText)
                }}
              />
            </Tooltip>
          </label>
        </Tooltip>
      </div>
      {note && <p className={`tp-hint${note.bad ? ' bad' : ''}`} role={note.bad ? 'alert' : 'status'}>{note.text}</p>}
    </Section>
  )
}

/** What CustomCssStyle reports about the applied CSS that sanitizing can't see. */
const RUNTIME = /could not be contained|needs a newer browser/

export function CustomCssSection() {
  const applied = useLibrary((s) => s.collection.settings.theme.customCss ?? '')
  const readOnly = useLibrary((s) => s.readOnly)
  const roWhy = useReadOnlyWhy() // locked: the T4 wording, else the read-only reason
  const collection = useCustomCssProblems()
  const runtime = collection.filter((p) => RUNTIME.test(p))
  const gate = useCssGate()
  // CSS from a remote source that this device hasn't allowed is never shown or reused: the editor starts empty,
  // so whatever Apply allows is CSS the user typed (or CSS already allowed here).
  // `pending`: text the user just applied (allowed by Apply) while its hash is still being computed.
  const [pending, setPending] = useState<string | null>(null)
  const base = gate.waiting && applied !== pending ? '' : applied
  const [draft, setDraft] = useState(base)
  const [from, setFrom] = useState(base)
  const [changed, setChanged] = useState(false)
  if (from !== base) {
    setFrom(base)
    const fresh = draft === from || draft === base
    if (fresh) setDraft(base)
    setChanged(!fresh)
  }
  const id = useId()
  const { css, problems } = sanitizeCss(draft)
  const broken = draft.trim() !== '' && css.trim() === ''
  // Waiting CSS that sanitizes to nothing: show why there is nothing to allow.
  const shown = gate.waiting && gate.empty && !draft.trim() ? collection : draft === applied && !gate.waiting ? [...problems, ...runtime] : problems
  const apply = async () => {
    try {
      setPending(draft)
      await allowOwnCss(draft) // first, so the banner never shows for the user's own CSS
    } catch {
      toast.error('Could not save that choice on this device. Try again.')
    }
    await setThemeField('customCss', draft.trim() ? draft : undefined, 'synced')
  }
  const allow = async () => {
    try {
      if (gate.hash) await allowCollectionCss(gate.hash)
    } catch {
      toast.error('Could not save that choice on this device. Try again.')
    }
  }
  return (
    <Section title="Custom CSS">
      {gate.waiting && (
        <>
          <p className="tp-hint">This library has custom CSS, off on this device until you allow it. Review it below.</p>
          {/* P2-039: informed consent: the waiting CSS as text, read-only; it is never applied or put in the editor */}
          <pre className="tp-waiting" tabIndex={0} role="region" aria-label="CSS waiting for your OK">{applied}</pre>
          <Tooltip label={gate.empty ? 'Nothing to allow: none of this CSS can be used' : "Apply this library's styles on this device, then edit them"}>
            <button type="button" className="btn tp-allow" {...gated(!gate.hash || gate.empty, () => void allow())}>
              Allow on this device
            </button>
          </Tooltip>
        </>
      )}
      {changed && (
        <div className="tp-inline">
          <p className="tp-hint">The library's CSS changed</p>
          <Tooltip label="Replace your edits with the library's current CSS">
            <button type="button" className="btn" onClick={() => (setDraft(from), setChanged(false))}>
              Reload
            </button>
          </Tooltip>
        </div>
      )}
      <label htmlFor={id} className="sr-only">Custom CSS</label>
      <Tooltip label="CSS scoped to Linkr, saved in your library">
        <textarea
          id={id}
          className="tp-css code"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          spellCheck={false}
          rows={10}
          aria-describedby={`${id}-p ${id}-n`}
          placeholder=".tile { letter-spacing: 0.02em; }"
        />
      </Tooltip>
      <ul id={`${id}-p`} className="tp-problems" aria-live="polite">
        {shown.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <p id={`${id}-n`} className="tp-note">
        Style Linkr with your own CSS. Stable classes: <code>.shell</code> (the app), <code>.nav</code> (sidebar), <code>.mh</code> (group header), <code>.tile</code> (card). CSS can cover the screen or send what you type to another site. Only use CSS you trust.
      </p>
      <HelpLink topic="custom-css">About custom CSS</HelpLink>
      <Tooltip label={readOnly ? (roWhy ?? '') : broken ? 'Fix the problems listed above first' : draft === from ? 'No changes to apply yet' : 'Save this CSS to your library and apply it'}>
        <button
          type="button"
          className="btn pri"
          {...gated(broken || draft === from || readOnly, () => void apply())}
          aria-label="Apply custom CSS"
        >
          Apply
        </button>
      </Tooltip>
    </Section>
  )
}
