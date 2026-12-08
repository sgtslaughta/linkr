import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useLibrary } from '../../store/library'
import type { Group } from '../../model/types'
import { Tooltip } from '../tooltip/Tooltip'
import { place } from '../tooltip/place'
import { gate } from './gate'
import { hexToHsv, hsvToHex, toHex, type Hsv } from './colorMath'

export const HEX_ERROR = 'Use a hex color like #E4002B'
const MAX_SWATCHES = 12
const pct = (x: number) => Math.round(x * 100)
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)
const hasPopover = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype

/** A CSS color as #RRGGBB: hex/rgb() directly, anything else via the browser's computed color; null if neither works. */
function resolveHex(v: string): string | null {
  if (!v.trim()) return null
  const direct = toHex(v)
  if (direct || !globalThis.CSS?.supports?.('color', v)) return direct
  const probe = document.createElement('span')
  probe.style.color = v
  document.body.append(probe)
  const out = toHex(getComputedStyle(probe).color)
  probe.remove()
  return out
}

const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || document.documentElement.style.getPropertyValue(name).trim()

/** The theme's tag colors and accent, then colors already used for tags, types and groups: deduped, at most 12. */
function swatches(): string[] {
  const { settings, groups } = useLibrary.getState().collection
  const walk = (gs: Group[]): string[] => gs.flatMap((g) => [g.color ?? '', ...walk(g.groups)])
  const all = [
    ...['--tag1', '--tag2', '--tag3', '--tag4', '--accent'].map(cssVar),
    ...Object.values(settings.tags).map((t) => t?.color ?? ''),
    ...settings.types.map((t) => t.color ?? ''),
    ...walk(groups),
  ]
  return [...new Set(all.map((c) => toHex(c)).filter((c): c is string => !!c))].slice(0, MAX_SWATCHES)
}

interface Props {
  /** Any CSS color the field accepts; '' = none. */
  value: string
  /** Live, while dragging or typing: `#RRGGBB`, or '' for No color. */
  onChange?(hex: string): void
  /** Once per pick: pointer up, Enter, a swatch, No color, or closing with a changed color. */
  onCommit?(hex: string): void
  /** The field's name: the trigger reads "<label> color picker". */
  label: string
  /** Offer "No color" (the field is optional). */
  allowNone?: boolean
  /** Off, with this reason in the tooltip. */
  disabled?: string | boolean
}

/** In-app color picker: a swatch button opening a saturation/brightness plane, hue slider, hex field and swatches. */
export function ColorPicker({ value, onChange, onCommit, label, allowNone, disabled }: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const name = /colou?r$/i.test(label) ? `${label} picker` : `${label} color picker`
  const shown = resolveHex(value)
  const off = !!disabled
  return (
    <div className="cp" ref={wrap}>
      <Tooltip label={typeof disabled === 'string' && disabled ? disabled : 'Pick a color'}>
        <button
          ref={button}
          type="button"
          className="btn icon cp-btn"
          aria-label={name}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          {...gate(off, () => setOpen((o) => !o))}
        >
          <span className={shown ? 'cp-chip' : 'cp-chip cp-none'} style={shown ? { background: shown } : undefined} aria-hidden />
        </button>
      </Tooltip>
      {open && (
        <Popover
          id={id}
          title={/colou?r$/i.test(label) ? label : `${label} color`}
          start={shown ?? resolveHex(cssVar('--accent')) ?? '#000000'}
          allowNone={allowNone}
          wrap={wrap}
          anchor={button}
          onChange={(hex) => onChange?.(hex)}
          onCommit={(hex) => onCommit?.(hex)}
          onClose={(refocus) => {
            setOpen(false)
            if (refocus) button.current?.focus()
          }}
        />
      )}
    </div>
  )
}

interface PopoverProps {
  id: string
  title: string
  start: string
  allowNone?: boolean
  wrap: React.RefObject<HTMLDivElement | null>
  anchor: React.RefObject<HTMLButtonElement | null>
  onChange(hex: string): void
  onCommit(hex: string): void
  onClose(refocus: boolean): void
}

function Popover({ id, title, start, allowNone, wrap, anchor, onChange, onCommit, onClose }: PopoverProps) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(start) ?? { h: 0, s: 0, v: 0 })
  const hex = hsvToHex(hsv)
  const [draft, setDraft] = useState<string | null>(null)
  const [bad, setBad] = useState(false)
  const [list] = useState(swatches)
  const pop = useRef<HTMLDivElement>(null)
  const plane = useRef<HTMLDivElement>(null)
  const committed = useRef(start)
  const latest = useRef({ hex, onCommit, onClose })
  useEffect(() => {
    latest.current = { hex, onCommit, onClose }
  })

  const set = (next: Hsv) => {
    setHsv(next)
    setDraft(null)
    setBad(false)
    onChange(hsvToHex(next))
  }
  const commit = (h = latest.current.hex) => {
    if (h === committed.current) return
    committed.current = h
    latest.current.onCommit(h)
  }
  // Every way out (Esc, a press outside, Tab away, the trigger, the surface closing) keeps a changed color.
  const skip = useRef(false)
  useEffect(() => {
    return () => {
      if (!skip.current) commit()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- unmount only; commit reads refs
  const close = (refocus: boolean) => latest.current.onClose(refocus)

  // Top layer where supported (above modal dialogs), placed under the trigger and kept 8px inside the viewport.
  useLayoutEffect(() => {
    const el = pop.current
    if (!el) return
    if (hasPopover && !el.matches(':popover-open')) el.showPopover()
    const put = () => {
      const a = anchor.current?.getBoundingClientRect()
      if (!a) return
      const { width, height } = el.getBoundingClientRect()
      const p = place({ x: a.left, y: a.top, w: a.width, h: a.height }, { w: width, h: height }, 'bottom', { w: innerWidth, h: innerHeight }, 4, 8)
      el.style.left = `${Math.round(p.x)}px`
      el.style.top = `${Math.round(p.y)}px`
    }
    put()
    plane.current?.focus()
    addEventListener('resize', put)
    addEventListener('scroll', put, true)
    return () => {
      removeEventListener('resize', put)
      removeEventListener('scroll', put, true)
    }
  }, [anchor])

  // Light dismiss: a press outside the trigger and the picker closes it (and keeps a changed color).
  useEffect(() => {
    const down = (e: globalThis.PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) latest.current.onClose(false)
    }
    document.addEventListener('pointerdown', down, true)
    return () => document.removeEventListener('pointerdown', down, true)
  }, [wrap])

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (!r.width || !r.height) return
    set({ h: hsv.h, s: clamp01((e.clientX - r.left) / r.width), v: clamp01(1 - (e.clientY - r.top) / r.height) })
  }
  const onPlaneKey = (e: KeyboardEvent) => {
    const d = e.shiftKey ? 0.1 : 0.01
    const step: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }
    if (e.key === 'Enter') commit()
    else if (step[e.key]) {
      const [ds, dv] = step[e.key]
      set({ h: hsv.h, s: clamp01(Math.round((hsv.s + ds) * 100) / 100), v: clamp01(Math.round((hsv.v + dv) * 100) / 100) })
    } else return
    e.preventDefault()
    e.stopPropagation()
  }
  const applyHex = () => {
    if (draft === null) return
    const t = draft.trim().replace(/^#?/, '#')
    const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t) ? toHex(t) : null
    if (!h) return setBad(true)
    set(hexToHsv(h)!)
    commit(h)
  }
  const pick = (h: string) => {
    set(hexToHsv(h)!)
    commit(h)
  }

  return (
    <div
      ref={pop}
      id={id}
      className="cp-pop"
      role="dialog"
      aria-label={title}
      popover={hasPopover ? 'manual' : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          close(true)
        } else if (e.key !== 'Tab') e.stopPropagation() // keep list and panel shortcuts out of the picker
      }}
      onBlur={(e) => {
        const to = e.relatedTarget as Node | null
        if (to && !wrap.current?.contains(to)) close(false) // Tab left the picker
      }}
    >
      <div
        ref={plane}
        className="cp-plane"
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct(hsv.s)}
        aria-valuetext={`saturation ${pct(hsv.s)}%, brightness ${pct(hsv.v)}%`}
        style={{ background: `linear-gradient(to top,#000,transparent), linear-gradient(to right,#fff,transparent), hsl(${Math.round(hsv.h)} 100% 50%)` }}
        onKeyDown={onPlaneKey}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId)
          e.currentTarget.focus()
          fromPointer(e)
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture?.(e.pointerId) && fromPointer(e)}
        onPointerUp={() => commit()}
      >
        <span className="cp-thumb" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }} aria-hidden />
      </div>
      <input
        className="cp-hue"
        type="range"
        min={0}
        max={360}
        step={1}
        aria-label="Hue"
        aria-valuetext={`${Math.round(hsv.h)} degrees`}
        value={Math.round(hsv.h)}
        onChange={(e) => set({ ...hsv, h: Number(e.target.value) })}
        onPointerUp={() => commit()}
      />
      <div className="cp-row">
        <span className="cp-chip cp-now" style={{ background: hex }} aria-hidden />
        <label htmlFor={`${id}-hex`}>Hex</label>
        <input
          id={`${id}-hex`}
          className="mono cp-hex"
          type="text"
          spellCheck={false}
          maxLength={7}
          value={draft ?? hex}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? `${id}-err` : undefined}
          onChange={(e) => {
            setDraft(e.target.value.toUpperCase())
            setBad(false)
          }}
          onBlur={applyHex}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            applyHex()
          }}
        />
      </div>
      {bad && (
        <small id={`${id}-err`} className="cp-err" role="alert">
          {HEX_ERROR}
        </small>
      )}
      {list.length > 0 && (
        <div className="cp-sws" role="group" aria-label="Suggested colors">
          {list.map((c) => (
            <Tooltip key={c} label={c}>
              <button type="button" className="cp-sw" aria-label={`Use ${c}`} aria-pressed={c === hex} style={{ background: c }} onClick={() => pick(c)} />
            </Tooltip>
          ))}
        </div>
      )}
      {allowNone && (
        <button
          type="button"
          className="btn cp-nocolor"
          onClick={() => {
            skip.current = true
            onChange('')
            onCommit('')
            onClose(true)
          }}
        >
          No color
        </button>
      )}
    </div>
  )
}
