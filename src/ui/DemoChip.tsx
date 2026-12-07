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

/** The top-bar chip while no source is chosen: the demo is not saved, and this is the way to start for real. */
export function DemoChip() {
  const pulse = usePulse()
  return (
    <>
      <Tooltip label="Demo: nothing is saved. Choose where your library lives">
        <button
          type="button"
          className="sync"
          data-demo=""
          data-short=""
          onClick={requestWelcome}
          aria-label="Demo, not saved. Get started"
        >
          <i key={pulse} data-s="demo" className={pulse ? 'pulse' : undefined} aria-hidden />
          <span className="sync-long" aria-hidden>Demo · not saved</span>
          <span className="sync-short" aria-hidden>Demo</span>
          <span className="sync-act" aria-hidden>Get started</span>
          <ArrowRight size={14} strokeWidth={2} aria-hidden />
        </button>
      </Tooltip>
      <span className="sr-only" role="status">Demo, not saved</span>
    </>
  )
}
