import { useEffect, useRef, useState, type FocusEvent } from 'react'
import { Pause, Play } from 'lucide-react'
import { Footer, Scenes, STEPS } from './HowItWorksScenes'
import { Tooltip } from '../tooltip/Tooltip'

/** Time on each step; the progress bar fill runs the same 3.5 s in CSS. */
export const STEP_MS = 5000
const TICK = 100

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => typeof matchMedia === 'function' && matchMedia(query).matches)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const m = matchMedia(query)
    const f = () => setOn(m.matches)
    f()
    m.addEventListener?.('change', f)
    return () => m.removeEventListener?.('change', f)
  }, [query])
  return on
}

function useHidden(): boolean {
  const [h, setH] = useState(() => document.hidden)
  useEffect(() => {
    const f = () => setH(document.hidden)
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [])
  return h
}

/**
 * The four-step "how Linkr works" figure. The text carries the meaning; the drawings are decorative.
 * Auto-advances every 3.5 s unless hovered, keyboard-focused, paused, hidden or reduced-motion.
 */
export function HowItWorks({ large = false }: { large?: boolean }) {
  const [step, setStep] = useState(0)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [userPause, setUserPause] = useState(false)
  const [said, setSaid] = useState('') // live region text, set only when the user picks a step
  const hidden = useHidden()
  const still = useMedia('(prefers-reduced-motion: reduce)')
  const paused = hover || focus || userPause || hidden
  const elapsed = useRef(0)
  // Only focus that follows a key press pauses: a click's focus, or the dialog's own focus on open, must not stall it.
  const lastInput = useRef<'key' | 'other'>('other')

  useEffect(() => {
    elapsed.current = 0
  }, [step])
  useEffect(() => {
    const key = () => (lastInput.current = 'key')
    const other = () => (lastInput.current = 'other')
    addEventListener('keydown', key, true)
    addEventListener('pointerdown', other, true)
    return () => {
      removeEventListener('keydown', key, true)
      removeEventListener('pointerdown', other, true)
    }
  }, [])
  useEffect(() => {
    if (paused || still) return
    const t = setInterval(() => {
      elapsed.current += TICK
      if (elapsed.current >= STEP_MS) {
        elapsed.current = 0
        setStep((s) => (s + 1) % STEPS.length)
        setSaid('')
      }
    }, TICK)
    return () => clearInterval(t)
  }, [paused, still])

  const jump = (i: number) => {
    if (i === step) return
    elapsed.current = 0
    setStep(i)
    setSaid(`${STEPS[i].title}. ${STEPS[i].text}`)
  }
  const onBlur = (e: FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false)
  }

  return (
    <figure
      className={`hiw${large ? ' lg' : ''}`}
      aria-label="How Linkr works, in four steps"
      data-step={step}
      data-no-autofocus="" // Dialog opens on its primary action, not on the pause button
      data-paused={paused || undefined}
      data-still={still || undefined}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(lastInput.current === 'key')}
      onBlur={onBlur}
    >
      <div className="stage">
        {!still && (
          <Tooltip label="Pause or play the animation">
            <button
              type="button"
              className="pp"
              aria-label="Pause animation"
              aria-pressed={userPause}
              onClick={() => setUserPause((p) => !p)}
            >
              {userPause ? <Play size={12} strokeWidth={1.5} aria-hidden /> : <Pause size={12} strokeWidth={1.5} aria-hidden />}
            </button>
          </Tooltip>
        )}
        <Scenes step={step} />
        <div className="txt">
          {STEPS.map((s, i) => (
            <div key={s.title} className={`beat${i === step ? ' on' : ''}`} aria-hidden={i !== step || undefined}>
              <span className="n">
                <b>{i + 1}</b> / {STEPS.length}
              </span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
          <div className="dots">
            {STEPS.map((s, i) => (
              <Tooltip key={s.title} label={s.title}>
                <button
                  type="button"
                  className={i < step ? 'done' : undefined}
                  aria-label={`Step ${i + 1}: ${s.title}`}
                  aria-current={i === step ? 'step' : undefined}
                  onClick={() => jump(i)}
                >
                  {i === step && <i />}
                </button>
              </Tooltip>
            ))}
          </div>
        </div>
      </div>
      <Footer />
      <div className="sr-only" aria-live="polite">
        {said}
      </div>
    </figure>
  )
}
