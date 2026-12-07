import { useRef, type KeyboardEvent } from 'react'
import { VIEWS, type ViewId } from '../../views/registry'
import { Tip } from '../tooltip/Tip'

interface Props {
  value: ViewId
  onChange(v: ViewId): void
}

/** Compact segmented radiogroup of the built views. Hidden until there are two to choose from. */
export function ViewSwitcher({ value, onChange }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const shown = VIEWS.filter((v) => v.available)
  if (shown.length < 2) return null
  const at = Math.max(0, shown.findIndex((v) => v.id === value))
  // Roving focus: arrows move and choose, like native radios.
  const onKey = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!by) return
    e.preventDefault()
    const i = (at + by + shown.length) % shown.length
    onChange(shown[i].id)
    ref.current?.querySelectorAll<HTMLElement>('[role=radio]')[i]?.focus()
  }
  return (
    <div ref={ref} className="vs" data-tour="views" role="radiogroup" aria-label="View" onKeyDown={onKey}>
      {shown.map((v, i) => {
        const on = i === at
        const Icon = v.icon
        return (
          <Tip id={`view.${v.id}`}>
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={v.label}
              tabIndex={on ? 0 : -1}
              className="vs-opt"
              onClick={() => onChange(v.id)}
            >
              <Icon size={16} strokeWidth={1.5} aria-hidden />
              <span className="vs-l" aria-hidden>{v.label}</span>
            </button>
          </Tip>
        )
      })}
    </div>
  )
}
