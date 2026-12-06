import { useId, useState } from 'react'
import { useLibrary } from '../../store/library'
import { setDeviceTheme } from '../../theme/device'
import { setThemeField } from '../../theme/edit'
import { BUILTIN_PRESETS, applyPreset, makePreset, presetFromYaml, presetToYaml } from '../../theme/presets'
import type { Preset } from '../../theme/types'
import { sanitizeCss } from '../../theme/customCss'
import { allowOwnCss, useCustomCssProblems } from '../CustomCssStyle'
import { toast } from '../kit/toast'
import { ChoiceField, RangeField, Section, TextField, usePanel } from './fields'

const opts = (...vals: string[]) => vals.map((value) => ({ value, label: value.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) }))

export function SlotsSection() {
  return (
    <Section title="Slots">
      <ChoiceField label="Header" path="slots.header" options={opts('plain', 'monumental-count', 'sign-band', 'header-plane')} />
      <ChoiceField label="Shortname" path="slots.shortname" options={opts('pill', 'catalog-number', 'gate-code')} />
      <TextField label="Shortname prefix" path="slots.shortPrefix" maxLength={8} title="Up to 8 characters before each shortname, e.g. LR- · Enter applies" />
      <ChoiceField label="Grid" path="slots.grid" options={opts('none', 'faint', 'visible')} />
      <RangeField label="Grid cell" path="slots.gridCell" min={12} max={48} step={1} unit="px" />
      <ChoiceField label="Tags" path="slots.tags" options={opts('chip', 'colour-strip')} />
      <ChoiceField label="Icons" path="slots.icons" options={opts('favicon', 'pictogram')} />
      <ChoiceField label="Accent" path="slots.accentRule" options={[{ value: 'everywhere', label: 'Everywhere' }, { value: 'active-path-only', label: 'Active path only' }]} />
      <ChoiceField label="Detail plot" path="slots.detailPlot" options={opts('none', 'pulse')} />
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

const addPreset = (p: Preset) =>
  useLibrary.getState().edit((d) => void (d.settings.theme.presets = [...(d.settings.theme.presets ?? []), p]))

export function PresetsSection() {
  const { scope, layer, resolved } = usePanel()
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
    const p = makePreset(synced, resolved.id, name.trim())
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
  const row = (p: Preset, own: boolean) => (
    <li key={p.id}>
      <span className="tp-pname">{p.name}</span>
      <button type="button" className="btn" onClick={() => apply(p)} disabled={scope === 'synced' && readOnly} aria-label={`Apply preset ${p.name}`} title={`Use ${p.name} (Undo restores the current theme)`}>
        Apply
      </button>
      <button type="button" className="btn" onClick={() => download(p)} aria-label={`Export preset ${p.name}`} title="Download as a .linkr-theme.yaml file">
        Export
      </button>
      {own && (
        <button type="button" className="btn" disabled={readOnly} onClick={() => remove(p)} aria-label={`Delete preset ${p.name}`} title="Delete this preset from your library">
          Delete
        </button>
      )}
    </li>
  )
  return (
    <Section title="Presets">
      <ul className="tp-presets">
        {BUILTIN_PRESETS.map((p) => row(p, false))}
        {(synced.presets ?? []).map((p) => row(p, true))}
      </ul>
      <div className="tp-inline">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Preset name" title="A name for the current look" placeholder="Preset name" />
        <button type="button" className="btn" disabled={!name.trim() || readOnly} onClick={save} aria-label="Save current as preset" title="Save the current look as a preset in your library">
          Save current as…
        </button>
      </div>
      <label htmlFor={`${id}-y`} className="sr-only">Preset YAML</label>
      <textarea id={`${id}-y`} className="tp-css" rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} spellCheck={false} title="Paste a preset's YAML here" placeholder={'name: …\ntheme:\n  base: index-grid'} />
      <div className="tp-inline">
        <button type="button" className="btn" disabled={!paste.trim() || readOnly} onClick={() => importText(paste)} aria-label="Import pasted preset" title="Add the pasted preset to your library">
          Import pasted
        </button>
        <label className="btn" title="Add a preset from a .linkr-theme.yaml file">
          Import file…
          <input
            type="file"
            className="sr-only"
            accept=".yaml,.yml,text/yaml,application/yaml"
            disabled={readOnly}
            aria-label="Import preset file"
            title="Add a preset from a .linkr-theme.yaml file"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void f.text().then(importText)
            }}
          />
        </label>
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
  const runtime = useCustomCssProblems().filter((p) => RUNTIME.test(p))
  const [draft, setDraft] = useState(applied)
  const id = useId()
  const { css, problems } = sanitizeCss(draft)
  const broken = draft.trim() !== '' && css.trim() === ''
  const shown = draft === applied ? [...problems, ...runtime] : problems
  const apply = async () => {
    try {
      await allowOwnCss(draft) // first, so the banner never shows for the user's own CSS
    } catch {
      toast('Could not save that choice on this device. Try again.')
    }
    await setThemeField('customCss', draft.trim() ? draft : undefined, 'synced')
  }
  return (
    <Section title="Custom CSS">
      <label htmlFor={id} className="sr-only">Custom CSS</label>
      <textarea
        id={id}
        className="tp-css"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        spellCheck={false}
        rows={10}
        aria-describedby={`${id}-p ${id}-n`}
        title="CSS for Linkr only; it is scoped to the app and saved in your library"
        placeholder=".row { letter-spacing: 0.02em; }"
      />
      <ul id={`${id}-p`} className="tp-problems" aria-live="polite">
        {shown.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <p id={`${id}-n`} className="tp-note">
        Custom CSS only styles Linkr. CSS you allow can still cover the screen or reveal what you type in fields to a site it loads images from — only use CSS you trust.
      </p>
      <button
        type="button"
        className="btn pri"
        disabled={broken || draft === applied || readOnly}
        onClick={() => void apply()}
        aria-label="Apply custom CSS"
        title={broken ? 'Fix the problems listed above first' : 'Save this CSS to your library and apply it'}
      >
        Apply
      </button>
    </Section>
  )
}
