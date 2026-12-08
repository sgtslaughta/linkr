import { Check } from 'lucide-react'
import { Tooltip } from '../tooltip/Tooltip'

export interface Step {
  id: string
  label: string
}

interface Props {
  steps: Step[]
  /** Index of the step shown now; earlier ones are complete. */
  current: number
  /** Go back to a completed step. */
  onGo(i: number): void
}

/**
 * Numbered steps: complete (check icon, a button back), current (aria-current="step"), upcoming. The state is in
 * the icon and a visually hidden word, never colour alone. Narrow screens show "Step 2 of 4 · Connect" instead.
 */
export function Stepper({ steps, current, onGo }: Props) {
  return (
    <nav className="stp" aria-label="Setup steps">
      <ol className="stp-l">
        {steps.map((s, i) => {
          const state = i < current ? 'complete' : i === current ? 'current' : 'upcoming'
          const mark = (
            <>
              <span className="stp-n" aria-hidden>
                {state === 'complete' ? <Check size={14} strokeWidth={2} /> : i + 1}
              </span>
              <span className="stp-t">{s.label}</span>
              <span className="sr-only">, {state}</span>
            </>
          )
          return (
            <li key={s.id} className={`stp-i ${state}`} aria-current={state === 'current' ? 'step' : undefined}>
              {state === 'complete' ? (
                <Tooltip label={`Back to ${s.label}`}>
                  <button type="button" className="stp-b" onClick={() => onGo(i)}>
                    {mark}
                  </button>
                </Tooltip>
              ) : (
                <span className="stp-b">{mark}</span>
              )}
            </li>
          )
        })}
      </ol>
      {/* only one of the list and this line is displayed (CSS), so screen readers get exactly one */}
      <p className="stp-c">
        Step {current + 1} of {steps.length} · {steps[current]?.label}
      </p>
    </nav>
  )
}
