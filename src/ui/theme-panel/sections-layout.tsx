import { useId, useState } from 'react'
import { isImageFieldUrl, saveLocalBackground } from '../../theme/background'
import { SPAN_PX, cardSpan } from '../../theme/apply'
import { BUILTINS } from '../../theme/builtins'
import { setThemeField } from '../../theme/edit'
import type { Background, CardField } from '../../theme/types'
import { DENSITIES } from '../views/density'
import { ColorPicker } from '../kit/ColorPicker'
import { useColorSuggestions } from '../useColorSuggestions'
import { ChoiceField, CommitText, RangeField, ResetButton, Section, shownColor, usePanel, useSet } from './fields'
import { Tooltip } from '../tooltip/Tooltip'

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
const spanLabel = (n: number) => (n === 1 ? '1 column' : `${n} columns`)

export function ShapeSection() {
  const { resolved } = usePanel()
  // as rowDelta (apply.ts): a theme row height that isn't px gives no delta
  const themeRowH = parseFloat(BUILTINS[resolved.id]?.[resolved.mode].rowH ?? '')
  const rowD = (x: number) => (Number.isFinite(themeRowH) ? x - themeRowH : 0)
  // same -16…+32 span around the theme's own height everywhere, so the 0 thumb sits at one track position (P3-087)
  const [rowMin, rowMax] = Number.isFinite(themeRowH) ? [themeRowH - 16, themeRowH + 32] : [32, 80]
  const root = document.documentElement.style
  // Grid themes (IG, CG): cards snap to grid tracks, so Card width picks a span of 1–3 tracks (written as SPAN_PX, read back by cardSpan).
  const grid = resolved.slots.grid !== 'none'
  return (
    <Section title="Shape">
      <RangeField label="Corner radius" path="tokens.radius" min={0} max={16} step={1} unit="px" desc="Rounding of cards, buttons and fields" />
      <RangeField label="Spacing" path="tokens.space" min={4} max={16} step={1} unit="px" desc="Gaps and padding in cards, rows, sidebar and details" />
      <RangeField
        label="Row height"
        path="tokens.rowH"
        min={rowMin}
        max={rowMax}
        step={1}
        unit="px"
        format={(x) => signed(rowD(x))}
        preview={(x) => root.setProperty('--row-d', `${rowD(x)}px`)}
        desc="Taller (+) or shorter (−) than the theme's own rows, in Table, Columns, Start and the sidebar"
      />
      <RangeField label="Icon size" path="tokens.iconSize" min={12} max={32} step={1} unit="px" desc="Link and sidebar icons in every view" />
      <RangeField label="Border width" path="tokens.borderW" min={0} max={3} step={0.5} unit="px" desc="Lines around cards, rows, columns and panels" />
      {grid ? (
        <RangeField
          key="span"
          label="Card width"
          path="tokens.cardW"
          min={SPAN_PX[0]}
          max={SPAN_PX[2]}
          step={SPAN_PX[1] - SPAN_PX[0]}
          unit="px"
          format={(x) => spanLabel(cardSpan(`${x}px`))}
          preview={(x) => root.setProperty('--card-span', String(cardSpan(`${x}px`)))}
          desc="Cards span 1–3 grid columns"
        />
      ) : (
        <RangeField key="px" label="Card width" path="tokens.cardW" min={120} max={320} step={4} unit="px" desc="Minimum card width; cards stretch to fill the row" />
      )}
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
      <ChoiceField label="Sidebar" path="layout.sidebar" options={opts(['left', 'Left'], ['right', 'Right'], ['floating', 'Floating'], ['hidden', 'Hidden'])} desc="Wide screens only; on a phone the groups open from Show groups" />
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
      <ChoiceField label="Library stats card" path="slots.detailPlot" options={opts(['stats', 'Show'], ['none', 'Hide'])} desc="Whole-library stats in the detail pane when no link is selected" />
    </Section>
  )
}

const KINDS = opts<Background['kind']>(['none', 'None'], ['solid', 'Solid color'], ['gradient', 'Gradient'], ['image', 'Image URL'], ['local', 'Image from this device'])
const APPLY = ' · Enter or leave the field to apply'
const VALUE_HINT: Record<string, string> = {
  solid: 'A color, such as #1D3B6E',
  gradient: 'A CSS gradient, such as linear-gradient(135deg, #1D3B6E, #E4A11B)',
  image: 'An http:// or https:// image address',
}
const CLAMP = /^Surface transparency limited/

export function BackgroundSection() {
  const { resolved } = usePanel()
  const set = useSet()
  const clamp = resolved.issues.find((i) => CLAMP.test(i))
  // R11: opaque panels hide any background; say so and offer the fix.
  const covered = resolved.background.kind !== 'none' && parseFloat(resolved.tokens.surfaceAlpha) >= 1
  const hint = (
    <>
      {clamp && <p className="tp-hint" role="status">{clamp}</p>}
      {covered && (
        <div className="tp-inline">
          <p className="tp-hint tp-warn">Panels cover the background. Lower Surface opacity to let it show through.</p>
          <Tooltip label="Let the background show through panels">
            <button type="button" className="btn" onClick={() => set('tokens.surfaceAlpha', '0.85')}>
              Set to 85%
            </button>
          </Tooltip>
        </div>
      )}
    </>
  )
  return (
    <Section title="Background">
      <BackgroundFields />
      <RangeField label="Surface opacity" path="tokens.surfaceAlpha" min={0.3} max={1} step={0.05} percent hint={hint} desc="How solid cards and panels are; lower lets the background show through" />
      <RangeField label="Surface blur" path="tokens.surfaceBlur" min={0} max={24} step={1} unit="px" desc="Blurs the background behind see-through panels" />
    </Section>
  )
}

/** Background kind, value, blur, dim, tint. `group`: a synced group override, so no device-only images. */
export function BackgroundFields({ group = false }: { group?: boolean }) {
  const suggestions = useColorSuggestions()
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
          <Tooltip label={group ? "What sits behind this group's links" : 'What sits behind the app'}>
            <select id={id} aria-describedby={`${id}-d`} value={kind} onChange={(e) => pickKind(e.target.value as Background['kind'])}>
              {(group ? KINDS.filter((o) => o.value !== 'local') : KINDS).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Tooltip>
        </div>
        <ResetButton label="Background" path="background" />
        <p className="tp-hint" id={`${id}-d`}>{group ? "What sits behind this group's links" : 'What sits behind the app'}</p>
      </div>
      {kind in VALUE_HINT && (
        <div className="tp-row">
          <label htmlFor={`${id}-v`}>{kind === 'image' ? 'Image URL' : 'Value'}</label>
          <div className="tp-ctl">
            {kind === 'solid' && <ColorPicker label="Background" value={bg.kind === 'solid' ? (bg.value ?? '') : ''} onCommit={(value) => set('background', { ...extras, kind, value })} suggestions={suggestions} />}
            <CommitText
              id={`${id}-v`}
              className="mono"
              value={bg.kind === kind ? shownColor(bg.value ?? '') : ''}
              label={kind === 'image' ? 'Image URL' : 'Background value'}
              title={VALUE_HINT[kind] + APPLY}
              describedBy={`${id}-vd`}
              valid={kind === 'image' ? isImageFieldUrl : (v) => v.length <= 3000}
              explain={kind === 'image' ? (v) => (isImageFieldUrl(v) ? '' : `Use an http:// or https:// image address${group ? '' : '. For an image file, pick "Image from this device"'}`) : undefined}
              onError={setUrlError}
              onCommit={(value) => set('background', { ...extras, kind, value })}
            />
          </div>
          <ResetButton label={kind === 'image' ? 'Image URL' : 'Background value'} path="background.value" />
          <p className="tp-hint" id={`${id}-vd`}>{VALUE_HINT[kind]}</p>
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
          <p className="tp-hint">Images from this device stay on this device</p>
          {error && <p className="tp-hint bad" role="alert">{error}</p>}
        </div>
      )}
      {bg.kind !== 'none' && bg.kind !== 'solid' && (
        <>
          <RangeField label="Blur" path="background.blur" min={0} max={40} step={1} unit="px" desc="Softens the background" />
          <RangeField label="Dim" path="background.dim" min={0} max={0.9} step={0.05} percent desc="Darkens the background so text stays readable" />
          <div className="tp-row">
            <label htmlFor={`${id}-t`}>Tint</label>
            <div className="tp-ctl">
              <ColorPicker label="Tint" value={bg.tint ?? ''} alpha suggestions={suggestions} onCommit={(v) => set('background.tint', v)} />
              <CommitText id={`${id}-t`} className="mono" value={bg.tint ?? ''} label="Tint" placeholder="rgba(0,0,0,0.2)" describedBy={`${id}-td`} title={'A see-through color over the background' + APPLY} onCommit={(v) => set('background.tint', v)} />
            </div>
            <ResetButton label="Tint" path="background.tint" />
            <p className="tp-hint" id={`${id}-td`}>A see-through color laid over the background</p>
          </div>
        </>
      )}
    </>
  )
}
