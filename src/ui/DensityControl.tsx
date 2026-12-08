import { useRef, type KeyboardEvent } from 'react'
import { Rows2, Rows3, Rows4, type LucideIcon } from 'lucide-react'
import { setThemeField } from '../theme/edit'
import { useResolvedTheme } from '../theme/useTheme'
import { useLibrary } from '../store/library'
import { currentLib, setViewPrefs } from '../views/viewPrefs'
import { Tip } from './tooltip/Tip'
import { DENSITIES, type Density } from './views/density'

const ICONS: Record<Density, LucideIcon> = { compact: Rows4, comfortable: Rows3, spacious: Rows2 }
/** Saved in the library; a read-only library keeps it on this device. */
export const setDensity = (d: Density) =>
  useLibrary.getState().readOnly ? setViewPrefs(currentLib(), { density: d }) : void setThemeField('layout.density', d, 'synced')

/**
 * Top-bar density: a three-step segmented radiogroup (roving focus, arrows move and choose like native
 * radios). Each choice is one synced store.edit (kept on this device when read-only). The "Density" label folds away below 1500px (forms.css);
 * below 1280px the whole control moves into More (topFold.ts).
 */
export function DensityControl({ readOnly }: { readOnly: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const density = useResolvedTheme().layout.density
  const at = Math.max(0, DENSITIES.findIndex(([d]) => d === density))
  const choose = (i: number) => setDensity(DENSITIES[i][0])
  const onKey = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!by) return
    e.preventDefault()
    const i = (at + by + DENSITIES.length) % DENSITIES.length
    choose(i)
    ref.current?.querySelectorAll<HTMLElement>('[role=radio]')[i]?.focus()
  }
  return (
    <div ref={ref} className="density" role="radiogroup" aria-label="Density" onKeyDown={onKey}>
      <span className="lbl" aria-hidden>Density</span>
      {DENSITIES.map(([d, name], i) => {
        const Icon = ICONS[d]
        const on = i === at
        return (
          <Tip key={d} id={`density.${d}`} label={readOnly ? `${name} density (this device only)` : undefined}>
            <button
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={name}
              tabIndex={on ? 0 : -1}
              className="density-s"
              onClick={() => choose(i)}
            >
              <Icon size={16} strokeWidth={1.5} aria-hidden />
            </button>
          </Tip>
        )
      })}
    </div>
  )
}
