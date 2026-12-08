import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { Tooltip } from '../tooltip/Tooltip'
import { place } from '../tooltip/place'
import { gate } from './gate'
import { alphaOf, hexToHsv, hsvToHex, toHex, toRgba, type Hsv } from './colorMath'

export const HEX_ERROR = 'Use a hex color like #E4002B'
const pct = (x: number) => Math.round(x * 100)
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)
const hasPopover = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype
/** A see-through color's backdrop: a light checkerboard, drawn with CSS only. */
const CHECKER = 'repeating-conic-gradient(#ccc 0 25%, #fff 0 50%) 0 0 / 8px 8px'
const NAMED = /\bcolou?r$/i
/** An alpha picker with nothing chosen yet starts here: black at 20% (the old Tint placeholder). */
const ALPHA_START = 0.2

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

const accentHex = () => resolveHex(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || document.documentElement.style.getPropertyValue('--accent'))
/** Typed hex text as #RRGGBB (the # is optional), else null. */
const parseDraft = (d: string) => {
  const t = d.trim().replace(/^#?/, '#')
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t) ? toHex(t) : null
}

interface Props {
  /** Any CSS color the field accepts; '' = none. */
  value: string
  /** Live, while dragging or typing: `#RRGGBB` (`rgba()` with `alpha`), or '' for No color. */
  onChange?(color: string): void
  /** Once per pick: pointer up, Enter, a swatch, No color, or closing with a changed color. */
  onCommit?(color: string): void
  /** The field's name: the trigger reads "<label> color picker". */
  label: string
  /** Offer "No color" (the field is optional). */
  allowNone?: boolean
  /** Off, with this reason in the tooltip. */
  disabled?: string | boolean
  /** A see-through color: adds an Opacity slider and always emits `rgba()`. */
  alpha?: boolean
  /** Suggested colors (#RRGGBB), read when the picker opens. */
  suggestions?: () => string[]
}

/** In-app color picker: a swatch button opening a saturation/brightness plane, hue (and opacity) sliders, a hex field and swatches. */
export function ColorPicker({ value, onChange, onCommit, label, allowNone, disabled, alpha, suggestions }: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const name = NAMED.test(label) ? `${label} picker` : `${label} color picker`
  const shown = useMemo(() => resolveHex(value), [value])
  const shownA = alpha && shown ? alphaOf(value) : 1
  const fill = shown && (alpha ? `linear-gradient(${toRgba(shown, shownA)}, ${toRgba(shown, shownA)}), ${CHECKER}` : shown)
  const startA = alpha ? (shown ? shownA : ALPHA_START) : 1
  return (
    <div
      className="cp"
      ref={wrap}
      onBlur={(e) => {
        const to = e.relatedTarget as Node | null
        if (open && to && !wrap.current?.contains(to)) setOpen(false) // focus left the trigger and the picker
      }}
    >
      <Tooltip label={typeof disabled === 'string' && disabled ? disabled : 'Pick a color'}>
        <button
          ref={button}
          type="button"
          className="btn icon cp-btn"
          aria-label={name}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          {...gate(!!disabled, () => setOpen((o) => !o))}
        >
          <span className={fill ? 'cp-chip' : 'cp-chip cp-none'} style={fill ? { background: fill } : undefined} aria-hidden />
        </button>
      </Tooltip>
      {open && (
        <Popover
          id={id}
          title={NAMED.test(label) ? label : `${label} color`}
          start={shown ?? (alpha ? '#000000' : (accentHex() ?? '#000000'))}
          startA={startA}
          alpha={alpha}
          allowNone={allowNone}
          suggestions={suggestions}
          wrap={wrap}
          anchor={button}
          onChange={(c) => onChange?.(c)}
          onCommit={(c) => onCommit?.(c)}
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
  startA: number
  alpha?: boolean
  allowNone?: boolean
  suggestions?: () => string[]
  wrap: RefObject<HTMLDivElement | null>
  anchor: RefObject<HTMLButtonElement | null>
  onChange(color: string): void
  onCommit(color: string): void
  onClose(refocus: boolean): void
}

function Popover({ id, title, start, startA, alpha, allowNone, suggestions, wrap, anchor, onChange, onCommit, onClose }: PopoverProps) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(start) ?? { h: 0, s: 0, v: 0 })
  const [a, setA] = useState(startA)
  const [list] = useState(() => suggestions?.() ?? [])
  const hex = hsvToHex(hsv)
  const fmt = (h: string, al: number) => (alpha ? toRgba(h, al) : h)
  const out = fmt(hex, a)
  const [draft, setDraft] = useState<string | null>(null)
  const [bad, setBad] = useState(false)
  const pop = useRef<HTMLDivElement>(null)
  const plane = useRef<HTMLDivElement>(null)
  const committed = useRef(fmt(start, startA))
  const latest = useRef({ out, a, draft, fmt, onCommit, onClose })
  useEffect(() => {
    latest.current = { out, a, draft, fmt, onCommit, onClose }
  })

  const set = (next: Hsv, na = a) => {
    setHsv(next)
    setA(na)
    setDraft(null)
    setBad(false)
    onChange(fmt(hsvToHex(next), na))
  }
  const commit = (c = latest.current.out) => {
    if (c === committed.current) return
    committed.current = c
    latest.current.onCommit(c)
  }
  // Every way out (Esc, a press outside, focus leaving, the trigger, the surface closing) keeps a changed color,
  // including a valid hex typed but not yet applied.
  const skip = useRef(false)
  useEffect(() => {
    return () => {
      if (skip.current) return
      const { draft: d, a: al, fmt: f } = latest.current
      const typed = d === null ? null : parseDraft(d)
      commit(typed ? f(typed, al) : undefined)
    }
  }, []) // unmount only; commit reads refs
  const close = (refocus: boolean) => latest.current.onClose(refocus)

  // Top layer where supported (above modal dialogs), placed under the trigger and kept 8px inside the viewport.
  useLayoutEffect(() => {
    const el = pop.current
    if (!el) return
    if (hasPopover && !el.matches(':popover-open')) el.showPopover()
    const put = () => {
      const r = anchor.current?.getBoundingClientRect()
      if (!r) return
      const { width, height } = el.getBoundingClientRect()
      const p = place({ x: r.left, y: r.top, w: r.width, h: r.height }, { w: width, h: height }, 'bottom', { w: innerWidth, h: innerHeight }, 4, 8)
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

  // Light dismiss: a press outside the trigger and the picker closes it, keeping a changed color. The press is not
  // swallowed: it also does what was pressed.
  useEffect(() => {
    const down = (e: globalThis.PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) latest.current.onClose(false)
    }
    document.addEventListener('pointerdown', down, true)
    return () => document.removeEventListener('pointerdown', down, true)
  }, [wrap])

  /** A picked hex as hsv; a grey or black has no hue of its own, so it keeps the current one. */
  const toHsv = (h: string): Hsv => {
    const n = hexToHsv(h)!
    return n.s === 0 || n.v === 0 ? { ...n, h: hsv.h } : n
  }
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
  const pick = (h: string) => {
    set(toHsv(h))
    commit(fmt(h, a))
  }
  const applyHex = () => {
    if (draft === null) return
    const h = parseDraft(draft)
    if (h) pick(h)
    else setBad(true)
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
      {alpha && (
        <input
          className="cp-alpha"
          type="range"
          min={0}
          max={100}
          step={1}
          aria-label="Opacity"
          aria-valuetext={`${pct(a)}%`}
          value={pct(a)}
          style={{ background: `linear-gradient(to right, transparent, ${hex}), ${CHECKER}` }}
          onChange={(e) => set(hsv, Number(e.target.value) / 100)}
          onPointerUp={() => commit()}
        />
      )}
      <div className="cp-row">
        <span className="cp-chip cp-now" style={{ background: alpha ? `linear-gradient(${out}, ${out}), ${CHECKER}` : hex }} aria-hidden />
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
