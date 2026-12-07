import { useId, useState } from 'react'
import { isImageFieldUrl, saveLocalBackground } from '../../theme/background'
import { setThemeField } from '../../theme/edit'
import type { Background, CardField } from '../../theme/types'
import { DENSITIES } from '../views/density'
import { ChoiceField, CommitText, RangeField, ResetButton, Section, ToggleField, usePanel, useSet } from './fields'
import { Tooltip } from '../tooltip/Tooltip'

export function ShapeSection() {
  return (
    <Section title="Shape">
      <RangeField label="Corner radius" path="tokens.radius" min={0} max={16} step={1} unit="px" />
      <RangeField label="Spacing" path="tokens.space" min={4} max={16} step={1} unit="px" />
      <RangeField label="Row height" path="tokens.rowH" min={32} max={72} step={1} unit="px" />
      <RangeField label="Icon size" path="tokens.iconSize" min={12} max={32} step={1} unit="px" />
      <RangeField label="Card width" path="tokens.cardW" min={120} max={320} step={4} unit="px" />
      <RangeField label="Border width" path="tokens.borderW" min={0} max={3} step={0.5} unit="px" />
    </Section>
  )
}

const opts = <T extends string>(...pairs: [T, string][]) => pairs.map(([value, label]) => ({ value, label }))
const FIELDS: [CardField, string][] = [
  ['short', 'Shortname'], ['icon', 'Icon'], ['domain', 'Domain'], ['type', 'Type'], ['tags', 'Tags'], ['desc', 'Description'],
  ['pinned', 'Pinned mark'], ['preview', 'Preview image'], ['notes', 'Notes'], ['added', 'Added'], ['updated', 'Updated'],
]

export function LayoutSection() {
  const { resolved } = usePanel()
  const set = useSet()
  const shown = resolved.layout.cardFields
  const toggle = (f: CardField, on: boolean) => set('layout.cardFields', FIELDS.map(([k]) => k).filter((k) => (k === f ? on : shown.includes(k))))
  return (
    <Section title="Layout">
      <ChoiceField label="Sidebar" path="layout.sidebar" options={opts(['left', 'Left'], ['right', 'Right'], ['floating', 'Floating'], ['hidden', 'Hidden'])} />
      <ChoiceField
        label="Column count"
        path="layout.columns"
        options={opts(['auto', 'Auto'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6'])}
        encode={(v) => (v === 'auto' ? v : Number(v))}
      />
      <ChoiceField label="Card style" path="layout.cardStyle" options={opts(['tile', 'Card'], ['icon', 'Icon'], ['preview', 'Preview'])} />
      <fieldset className="tp-checks">
        <legend>Card shows</legend>
        {FIELDS.map(([k, label]) => (
          <Tooltip label={`Show ${label.toLowerCase()} on each card, when the density has room`} key={k}>
            <label className="tp-check">
              <input type="checkbox" checked={shown.includes(k)} onChange={(e) => toggle(k, e.target.checked)} />
              {label}
            </label>
          </Tooltip>
        ))}
        <ResetButton label="Card shows" path="layout.cardFields" />
      </fieldset>
      <ChoiceField label="Density" path="layout.density" options={opts(...DENSITIES)} />
      <ToggleField label="Library stats card" path="slots.detailPlot" on="stats" off="none" title="Whole-library stats in the detail pane when no link is selected" />
    </Section>
  )
}

const KINDS = opts<Background['kind']>(['none', 'None'], ['solid', 'Solid color'], ['gradient', 'Gradient'], ['image', 'Image URL'], ['local', 'Image from this device'])
const VALUE_TIP: Record<string, string> = {
  solid: 'A colour, e.g. #1d3b6e · Enter applies',
  gradient: 'A CSS gradient, e.g. linear-gradient(135deg, #1d3b6e, #e4a11b) · Enter applies',
  image: 'An http:// or https:// image address · Enter applies',
}
const CLAMP = /^Surface transparency limited/

export function BackgroundSection() {
  const { resolved } = usePanel()
  const clamp = resolved.issues.find((i) => CLAMP.test(i))
  return (
    <Section title="Background">
      <BackgroundFields />
      <RangeField label="Surface opacity" path="tokens.surfaceAlpha" min={0.3} max={1} step={0.05} hint={clamp && <p className="tp-hint" role="status">{clamp}</p>} />
      <RangeField label="Surface blur" path="tokens.surfaceBlur" min={0} max={24} step={1} unit="px" />
    </Section>
  )
}

/** Background kind, value, blur, dim, tint. `group`: a synced group override, so no device-only images. */
export function BackgroundFields({ group = false }: { group?: boolean }) {
  const { resolved } = usePanel()
  const set = useSet()
  const id = useId()
  const bg = resolved.background
  const [kind, setKind] = useState<Background['kind']>(bg.kind)
  const [seen, setSeen] = useState(bg.kind)
  const [error, setError] = useState<string | null>(null)
  const [urlError, setUrlError] = useState('')
  if (seen !== bg.kind) {
    setSeen(bg.kind)
    setKind(bg.kind)
  }
  const extras = Object.fromEntries(Object.entries({ blur: bg.blur, dim: bg.dim, tint: bg.tint }).filter(([, v]) => v !== undefined))
  const pickKind = (k: Background['kind']) => {
    setKind(k)
    setError(null)
    setUrlError('')
    if (k === 'none') set('background', { kind: 'none' })
  }
  const pickFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const value = await saveLocalBackground(file)
      setError(null)
      // Device-bound: the image never leaves this device, whatever the scope.
      await setThemeField('background', { ...extras, kind: 'local', value }, 'device')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that image on this device')
    }
  }
  return (
    <>
      <div className="tp-row">
        <label htmlFor={id}>Background</label>
        <div className="tp-ctl">
          <Tooltip label="What sits behind the app">
            <select id={id} value={kind} onChange={(e) => pickKind(e.target.value as Background['kind'])}>
              {(group ? KINDS.filter((o) => o.value !== 'local') : KINDS).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Tooltip>
        </div>
        <ResetButton label="Background" path="background" />
      </div>
      {kind in VALUE_TIP && (
        <div className="tp-row">
          <label htmlFor={`${id}-v`}>{kind === 'image' ? 'Image URL' : 'Value'}</label>
          <div className="tp-ctl">
            <CommitText
              id={`${id}-v`}
              className="mono"
              value={bg.kind === kind ? (bg.value ?? '') : ''}
              label={kind === 'image' ? 'Image URL' : 'Background value'}
              title={VALUE_TIP[kind]}
              valid={kind === 'image' ? isImageFieldUrl : (v) => v.length <= 3000}
              explain={kind === 'image' ? (v) => (isImageFieldUrl(v) ? '' : `Use an http:// or https:// image address${group ? '' : '. For an image file, pick "Image from this device"'}`) : undefined}
              onError={setUrlError}
              onCommit={(value) => set('background', { ...extras, kind, value })}
            />
          </div>
          {urlError && kind === 'image' && <p className="tp-hint bad" id={`${id}-v-n`} role="alert">{urlError}</p>}
        </div>
      )}
      {kind === 'local' && !group && (
        <div className="tp-row">
          <label htmlFor={`${id}-f`}>Image file</label>
          <div className="tp-ctl">
            <Tooltip label="PNG, JPEG, GIF, WebP or AVIF, up to 8 MB">
              <input id={`${id}-f`} type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif" aria-label="Background image file" onChange={(e) => void pickFile(e.target.files?.[0])} />
            </Tooltip>
          </div>
          <p className="tp-note">Images from this device stay on this device.</p>
          {error && <p className="tp-hint bad" role="alert">{error}</p>}
        </div>
      )}
      {bg.kind !== 'none' && (
        <>
          <RangeField label="Blur" path="background.blur" min={0} max={40} step={1} unit="px" />
          <RangeField label="Dim" path="background.dim" min={0} max={0.9} step={0.05} />
          <div className="tp-row">
            <label htmlFor={`${id}-t`}>Tint</label>
            <div className="tp-ctl">
              <CommitText id={`${id}-t`} className="mono" value={bg.tint ?? ''} label="Tint" title="A translucent colour over the image, e.g. rgba(0,0,0,0.2) · Enter applies" onCommit={(v) => set('background.tint', v)} />
            </div>
            <ResetButton label="Tint" path="background.tint" />
          </div>
        </>
      )}
    </>
  )
}
