import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { contrast, isOpaqueColor } from '../../theme/contrast'
import { validateColor } from '../../model/validate'
import { setThemeField, setThemeFields } from '../../theme/edit'
import { isSafeTokenValue, tokenVar, type TokenKey } from '../../theme/tokens'
import { BUILTINS, DEFAULT_THEME_ID } from '../../theme/builtins'
import type { Background, Preset, ResolvedTheme, ThemeId, ThemeSettings } from '../../theme/types'
import { Tip } from '../tooltip/Tip'
import { Tooltip } from '../tooltip/Tooltip'
import { gate } from '../kit/gate'

export type Scope = 'synced' | 'device'

export interface PanelState {
  scope: Scope
  /** The layer being edited: the library's theme or this device's override. */
  layer: ThemeSettings
  resolved: ResolvedTheme
  /** Colors write `tokens.` (both modes) instead of the current mode's map. */
  both: boolean
  /** Commits instead of settings.theme / the device layer (a group's override): one call, one undo step. */
  write?(entries: [path: string, value: unknown][]): void
}

/** Commit entries to the layer being edited. */
const commitTo = (p: PanelState, entries: [string, unknown][]) => (p.write ? p.write(entries) : void setThemeFields(entries, p.scope))

export const PanelCtx = createContext<PanelState | null>(null)
export const usePanel = (): PanelState => {
  const c = useContext(PanelCtx)
  if (!c) throw new Error('usePanel outside ThemePanel')
  return c
}

type Map = Record<string, unknown>

/** The built-in a `base` stands for: itself, a user preset's base, else the default. */
export function builtinOf(base: string | undefined, presets: Preset[] = []): ThemeId {
  if (base && Object.hasOwn(BUILTINS, base)) return base as ThemeId
  return presets.find((p) => p.id === base)?.theme.base ?? DEFAULT_THEME_ID
}
const TOKEN_PATH = /^(tokens|light|dark)\./

/** The value at a dot path, or undefined. */
export function at(o: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((v, k) => (typeof v === 'object' && v !== null && Object.hasOwn(v, k) ? (v as Map)[k] : undefined), o)
}

/** The value in effect for a settings path (token paths read the resolved tokens of the current mode). */
export function effective(r: ResolvedTheme, path: string): unknown {
  const [head, ...rest] = path.split('.')
  const key = rest.join('.')
  if (TOKEN_PATH.test(path)) return r.tokens[key as TokenKey]
  if (head === 'slots' || head === 'layout' || head === 'background') return at(r[head], key)
  return undefined
}

const defined = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))

/**
 * One committed change (one undo step when synced). Background sub-fields write the whole background, based on
 * what is on screen when that is a device-only image; any background that ends up `local` goes to this device,
 * whatever the scope, so it never enters the library.
 */
export function useSet() {
  const p = usePanel()
  const { scope, layer, resolved } = p
  return (path: string, value: unknown) => {
    const m = /^background(?:\.(\w+))?$/.exec(path)
    if (p.write) {
      // A group override never holds a device-only image (it syncs with the library).
      const base = layer.background ?? (resolved.background.kind === 'local' ? { kind: 'none' } : resolved.background)
      const next = (m?.[1] ? defined({ ...base, [m[1]]: value }) : value) as Background | undefined
      if (m && next?.kind === 'local') return
      return p.write([[m ? 'background' : path, m ? next : value]])
    }
    if (!m) return void setThemeField(path, value, scope)
    const base = resolved.background.kind === 'local' ? resolved.background : (layer.background ?? resolved.background)
    const next = (m[1] ? defined({ ...base, [m[1]]: value }) : value) as Background | undefined
    void setThemeField('background', next, next?.kind === 'local' ? 'device' : scope)
  }
}

export function ResetButton({ label, path }: { label: string; path: string }) {
  const { layer } = usePanel()
  const set = useSet()
  const name = `Reset ${label} to theme default`
  const off = at(layer, path) === undefined
  return (
    <Tip id="reset" label={off ? 'Already the theme default' : undefined}>
      <button type="button" className="btn icon tp-reset" aria-label={name} tabIndex={off ? -1 : undefined} {...gate(off, () => set(path, undefined))}>
        <RotateCcw size={14} strokeWidth={1.5} aria-hidden />
      </button>
    </Tip>
  )
}

/** Field row: label, control(s), Reset, then what it does (`desc`, id `<id>-d`) and any hint below. */
export function Row({ label, path, id, children, hint, desc }: { label: string; path: string; id: string; children: ReactNode; hint?: ReactNode; desc?: string }) {
  return (
    <div className="tp-row">
      <label htmlFor={id}>{label}</label>
      <div className="tp-ctl">{children}</div>
      <ResetButton label={label} path={path} />
      {desc && <p className="tp-hint" id={`${id}-d`}>{desc}</p>}
      {hint}
    </div>
  )
}

/** The ids a control's aria-describedby lists. */
const ids = (...xs: (string | false | undefined)[]) => xs.filter(Boolean).join(' ') || undefined

/** A text input that commits on blur or Enter (one undo step), reverting on Escape-free invalid input. */
export function CommitText(p: { id?: string; value: string; label: string; title: string; onCommit(v: string): void; valid?(v: string): boolean; /** Why `valid` fails: the bad draft stays and `onError` gets the message (as you type once shown). */ explain?(v: string): string; onError?(msg: string): void; list?: string; maxLength?: number; className?: string; placeholder?: string; describedBy?: string }) {
  const [draft, setDraft] = useState(p.value)
  const [seen, setSeen] = useState(p.value)
  const [shown, setShown] = useState(false)
  if (seen !== p.value) {
    setSeen(p.value)
    setDraft(p.value)
    setShown(false)
  }
  const commit = () => {
    const v = draft.trim()
    if (v === p.value) return
    if (v && (p.valid ?? isSafeTokenValue)(v)) {
      p.onError?.('')
      p.onCommit(v)
    } else if (p.explain && v) {
      setShown(true)
      p.onError?.(p.explain(v))
    } else setDraft(p.value)
  }
  return (
    <Tooltip label={p.title}>
      <input
        id={p.id}
        className={p.className}
        type="text"
        value={draft}
        aria-label={p.label}
        list={p.list}
        maxLength={p.maxLength}
        spellCheck={false}
        placeholder={p.placeholder}
        aria-describedby={ids(p.describedBy, shown && !!p.id && !p.describedBy?.includes(`${p.id}-n`) && `${p.id}-n`)}
        aria-invalid={shown && !!p.explain?.(draft.trim()) ? true : undefined}
        onChange={(e) => {
          setDraft(e.target.value)
          if (shown) p.onError?.(p.explain?.(e.target.value.trim()) ?? '')
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          commit()
        }}
      />
    </Tooltip>
  )
}

/** The native `change` event: fired once when a slider drag or color pick ends (React's onChange fires per input). */
function useNativeChange<T extends HTMLInputElement>(onChange: (v: string) => void, sync?: string) {
  const ref = useRef<T>(null)
  const latest = useRef(onChange)
  useEffect(() => void (latest.current = onChange))
  useEffect(() => {
    const el = ref.current
    const on = () => el && latest.current(el.value)
    el?.addEventListener('change', on)
    return () => el?.removeEventListener('change', on)
  }, [])
  // Uncontrolled (so a picker isn't reset mid-pick): follow outside changes.
  useEffect(() => void (sync !== undefined && ref.current && (ref.current.value = sync)), [sync])
  return ref
}

const isColor = (v: string) => isSafeTokenValue(v) && (globalThis.CSS?.supports?.('color', v) ?? true)
const HEX6 = /^#[0-9a-f]{6}$/i
const toHex = (v: string) => (HEX6.test(v) ? v : /^#[0-9a-f]{3}$/i.test(v) ? '#' + [...v.slice(1)].map((c) => c + c).join('') : '#000000')
/** Hex reads uppercase; other color syntax as written. */
const shownColor = (v: string) => (/^#[0-9a-f]{3,8}$/i.test(v) ? v.toUpperCase() : v)
const AGAINST: Record<string, string> = { bg: 'Background', accent: 'Accent', surface: 'Surface' }

export function ColorField({ label, path, against, min = 4.5, desc }: { label: string; path: string; against?: string; min?: 4.5 | 3; desc?: string }) {
  const panel = usePanel()
  const { resolved, both } = panel
  const id = useId()
  const key = path as TokenKey
  const target = `${both ? 'tokens' : resolved.mode}.${key}`
  // Both modes: per-mode values would still win in resolve, so they go in the same edit.
  const set = (_: string, v: string) =>
    commitTo(panel, both ? [[target, v], [`light.${key}`, undefined], [`dark.${key}`, undefined]] : [[target, v]])
  const value = resolved.tokens[key] ?? ''
  // R8: the theme's own default never warns; a value any layer changed (library, device, group) is checked.
  const custom = value.toLowerCase() !== String(BUILTINS[resolved.id]?.[resolved.mode][key] ?? '').toLowerCase()
  const pick = useNativeChange<HTMLInputElement>((v) => v.toLowerCase() !== value.toLowerCase() && set(target, v), toHex(value))
  const ratio = against ? contrast(value, resolved.tokens[against as TokenKey] ?? '') : 0
  const failing = custom && ratio > 0 && ratio < min
  const [badAt, setBadAt] = useState({ at: value, msg: '' })
  const bad = badAt.at === value ? badAt.msg : '' // a change from outside clears it
  const ok = panel.write ? (v: string) => isColor(v) && isOpaqueColor(v) : isColor
  const explain = (v: string) => (ok(v) ? '' : validateColor(v).error ? 'Use a color like #1F3FFF, rgb(31 63 255) or a color name' : 'Use a color without transparency')
  const hint = (
    <p className="tp-hint bad" id={`${id}-n`} role={bad ? 'alert' : undefined} aria-live={bad ? undefined : 'polite'}>
      {bad || (failing && `Hard to read on ${AGAINST[against!] ?? against}: ${ratio.toFixed(1)}:1 (needs ${min}:1)`)}
    </p>
  )
  return (
    <Row label={label} path={target} id={id} hint={hint} desc={desc}>
      <Tooltip label={`Pick ${label.toLowerCase()}`}>
        <input ref={pick} type="color" className="tp-swatch" defaultValue={toHex(value)} aria-label={`${label} picker`} />
      </Tooltip>
      <CommitText id={id} className="mono" value={shownColor(value)} label={label} title={`${label}: a hex or rgb() color · Enter or leave the field to apply`} valid={ok} explain={explain} describedBy={ids(desc && `${id}-d`, `${id}-n`)} onError={(msg) => setBadAt({ at: value, msg })} onCommit={(v) => set(target, v)} />
    </Row>
  )
}

const fmt = (n: number) => String(Number(n.toFixed(3)))

/** `percent`: a 0–1 value shown as %. `format`: the readout (and spoken value) instead of value+unit. `preview`: more live CSS while dragging. */
export function RangeField({ label, path, min, max, step, unit = '', hint, desc, disabled, percent, format, preview }: { label: string; path: string; min: number; max: number; step: number; unit?: string; hint?: ReactNode; desc?: string; disabled?: boolean; percent?: boolean; format?(x: number): string; preview?(x: number): void }) {
  const { resolved } = usePanel()
  const set = useSet()
  const id = useId()
  const token = TOKEN_PATH.test(path)
  const n = parseFloat(String(effective(resolved, path) ?? ''))
  const value = Number.isFinite(n) ? n : min
  const [live, setLive] = useState<number | null>(null)
  const ref = useNativeChange<HTMLInputElement>((v) => {
    setLive(null)
    const x = Number(v)
    if (x !== value) set(path, token ? `${fmt(x)}${unit}` : x)
  })
  const shown = live ?? value
  const show = (x: number) => (format ? format(x) : percent ? `${Math.round(x * 100)}%` : `${fmt(x)}${unit}`)
  return (
    <Row label={label} path={path} id={id} hint={hint} desc={desc}>
      <Tooltip label={`${label}: ${show(min)} to ${show(max)} · release to apply`}>
        <input
          ref={ref}
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={shown}
          disabled={disabled}
          aria-describedby={desc ? `${id}-d` : undefined}
          aria-valuetext={show(shown)}
          onChange={(e) => {
            if (e.nativeEvent.type !== 'input') return // the native change listener commits
            const x = Number(e.target.value)
            setLive(x)
            // Live preview without a store edit: applyTheme rewrites the var on commit.
            if (token) document.documentElement.style.setProperty(tokenVar(path.split('.')[1] as TokenKey), `${fmt(x)}${unit}`)
            preview?.(x)
          }}
        />
      </Tooltip>
      <output htmlFor={id} className="tp-val">{show(shown)}</output>
    </Row>
  )
}

export function ChoiceField<T extends string>({ label, path, options, encode, desc }: { label: string; path: string; options: { value: T; label: string }[]; encode?(v: T): unknown; desc?: string }) {
  const { resolved } = usePanel()
  const set = useSet()
  const id = useId()
  return (
    <Row label={label} path={path} id={id} desc={desc}>
      <Tooltip label={`${label}: choose one`}>
        <select id={id} aria-describedby={desc ? `${id}-d` : undefined} value={String(effective(resolved, path) ?? '')} onChange={(e) => set(path, encode ? encode(e.target.value as T) : e.target.value)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Tooltip>
    </Row>
  )
}

export function TextField({ label, path, title, list, maxLength, desc }: { label: string; path: string; title: string; list?: string; maxLength?: number; desc?: string }) {
  const { resolved } = usePanel()
  const set = useSet()
  const id = useId()
  return (
    <Row label={label} path={path} id={id} desc={desc}>
      <CommitText id={id} value={String(effective(resolved, path) ?? '')} label={label} title={title} list={list} maxLength={maxLength} describedBy={desc && `${id}-d`} onCommit={(v) => set(path, v)} />
    </Row>
  )
}

/** On/off for an enum setting: `on` when checked, `off` when not. */
export function ToggleField({ label, path, on, off, title }: { label: string; path: string; on: string; off: string; title: string }) {
  const { resolved } = usePanel()
  const set = useSet()
  const id = useId()
  const checked = effective(resolved, path) === on
  return (
    <Row label={label} path={path} id={id}>
      <Tooltip label={title}>
        <span className="tp-check">
          <input id={id} type="checkbox" checked={checked} onChange={(e) => set(path, e.target.checked ? on : off)} />
          <span aria-hidden>{checked ? 'On' : 'Off'}</span>
        </span>
      </Tooltip>
    </Row>
  )
}

/** A collapsible panel section. */
export function Section({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="tp-sec" open={open}>
      <Tooltip label={`Show or hide ${title}`}>
        <summary>{title}</summary>
      </Tooltip>
      <div className="tp-body">{children}</div>
    </details>
  )
}
