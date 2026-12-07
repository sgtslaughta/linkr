import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { useLibrary } from '../store/library'
import { requestWelcome } from './welcomeRequest'
import { Tooltip } from './tooltip/Tooltip'

const REST_MS = 120_000
const still = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Counts up to replay the dot's two pulses: once on mount, again 2 min after the last edit. 0 = never (reduced motion). */
function usePulse(): number {
  const [n, setN] = useState(() => (still() ? 0 : 1))
  useEffect(() => {
    if (still()) return
    let t: ReturnType<typeof setTimeout> | undefined
    const off = useLibrary.subscribe((s, p) => {
      if (s.rev === p.rev) return
      clearTimeout(t)
      t = setTimeout(() => setN((x) => x + 1), REST_MS)
    })
    return () => (clearTimeout(t), off())
  }, [])
  return n
}

export const DEMO_TIP = "The demo isn't saved. Choose where your own library lives"

/**
 * The top-bar chip while no source is chosen: the one way to start for real (the banner says the demo isn't saved).
 * Always "Get started"; on the narrowest phones it folds into More instead (`folded`, topFold.ts).
 */
export function DemoChip({ folded = false }: { folded?: boolean }) {
  const pulse = usePulse()
  if (folded) return <span className="sr-only" role="status">Demo, not saved</span>
  return (
    <>
      <Tooltip label={DEMO_TIP}>
        <button
          type="button"
          className="sync"
          data-demo=""
          data-short=""
          onClick={requestWelcome}
          aria-label="Get started: the demo isn't saved"
        >
          <i key={pulse} data-s="demo" className={pulse ? 'pulse' : undefined} aria-hidden />
          <span className="sync-act" aria-hidden>Get started</span>
          <ArrowRight size={14} strokeWidth={2} aria-hidden />
        </button>
      </Tooltip>
      <span className="sr-only" role="status">Demo, not saved</span>
    </>
  )
}
