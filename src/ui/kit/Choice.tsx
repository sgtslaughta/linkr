import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { Tooltip } from '../tooltip/Tooltip'

export interface ChoiceOption<T> {
  value: T
  title: string
  desc?: string
  /** Capability notes, as text. */
  badges?: string[]
  icon?: ReactNode
  disabled?: boolean
}

interface RadioProps {
  role: 'radio'
  'aria-checked': boolean
  tabIndex: number
  onClick(): void
  disabled?: boolean
}

interface GroupProps<T> {
  label: string
  values: T[]
  value: T
  onChange(v: T): void
  className: string
  disabledAt(i: number): boolean
  render(i: number, on: boolean, props: RadioProps): ReactNode
}

const NEXT: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/** WAI-ARIA radio group: one tab stop (the checked one); arrows move and select, wrapping; Home/End. */
function RadioGroup<T>({ label, values, value, onChange, className, disabledAt, render }: GroupProps<T>) {
  const ref = useRef<HTMLDivElement>(null)
  const checked = Math.max(0, values.indexOf(value))
  const onKeyDown = (e: KeyboardEvent) => {
    const enabled = values.map((_, i) => i).filter((i) => !disabledAt(i))
    if (!enabled.length) return
    const at = Math.max(0, enabled.indexOf(checked))
    let to: number | undefined
    if (e.key in NEXT) to = enabled[(at + NEXT[e.key] + enabled.length) % enabled.length]
    else if (e.key === 'Home') to = enabled[0]
    else if (e.key === 'End') to = enabled[enabled.length - 1]
    if (to === undefined) return
    e.preventDefault()
    onChange(values[to])
    ref.current?.querySelectorAll<HTMLElement>('[role=radio]')[to]?.focus()
  }
  return (
    <div ref={ref} role="radiogroup" aria-label={label} className={className} onKeyDown={onKeyDown}>
      {values.map((v, i) =>
        render(i, i === checked && v === value, {
          role: 'radio',
          'aria-checked': v === value,
          tabIndex: i === checked ? 0 : -1,
          onClick: () => onChange(v),
          disabled: disabledAt(i) || undefined,
        }),
      )}
    </div>
  )
}

interface TilesProps<T> {
  label: string
  value: T
  options: ChoiceOption<T>[]
  onChange(v: T): void
  /** cards: one per row, for a decision; tiles: a grid. */
  layout?: 'tiles' | 'cards'
}

/** Tiles (or full-width cards) to pick one of: icon, title, one line, capability badges. Chosen: thick frame + dot. */
export function ChoiceTiles<T>({ label, value, options, onChange, layout = 'tiles' }: TilesProps<T>) {
  return (
    <RadioGroup
      label={label}
      values={options.map((o) => o.value)}
      value={value}
      onChange={onChange}
      className={`ch ch-${layout}`}
      disabledAt={(i) => !!options[i].disabled}
      render={(i, on, props) => {
        const o = options[i]
        return (
          <Tooltip label={o.desc ?? o.title} key={String(o.value)}>
            <button type="button" className={`ch-o${on ? ' on' : ''}`} {...props}>
              <span className="ch-dot" aria-hidden />
              {o.icon && (
                <span className="ch-i" aria-hidden>
                  {o.icon}
                </span>
              )}
              <span className="ch-t">{o.title}</span>
              {o.desc && <span className="ch-d">{o.desc}</span>}
              {!!o.badges?.length && (
                <span className="ch-bs">
                  {o.badges.map((b) => (
                    <span key={b} className="ch-b">
                      {b}
                    </span>
                  ))}
                </span>
              )}
            </button>
          </Tooltip>
        )
      }}
    />
  )
}

interface SegProps<T> {
  label: string
  value: T
  options: { value: T; label: string; title?: string }[]
  onChange(v: T): void
}

/** A row of joined buttons picking one value (e.g. Off · 30 s · 1 min). */
export function Segmented<T>({ label, value, options, onChange }: SegProps<T>) {
  return (
    <RadioGroup
      label={label}
      values={options.map((o) => o.value)}
      value={value}
      onChange={onChange}
      className="seg"
      disabledAt={() => false}
      render={(i, on, props) => (
        <Tooltip label={options[i].title ?? options[i].label} key={String(options[i].value)}>
          <button type="button" className={`seg-o${on ? ' on' : ''}`} {...props}>
            {options[i].label}
          </button>
        </Tooltip>
      )}
    />
  )
}
