import { create } from 'zustand'
import { TOUR_STEPS } from './tourSteps'

export type TourState = { status: 'unseen' | 'active' | 'done' | 'skipped'; step: number }

const KEY = 'linkr:tour'
const last = TOUR_STEPS.length - 1

/** The saved outcome; an unfinished tour is not saved, so it never resumes after a reload. */
export function readTour(): TourState {
  try {
    const s = (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<TourState> | null)?.status
    if (s === 'done' || s === 'skipped') return { status: s, step: 0 }
  } catch {
    /* unreadable: treat as unseen */
  }
  return { status: 'unseen', step: 0 }
}

export const useTourStore = create<TourState>(() => readTour())
/** The tour's current state. */
export const useTour = (): TourState => useTourStore()

let opener: Element | null = null
/** Undoes what the current step changed on the page (the drawer it opened), before focus goes back. */
let undoStep: (() => void) | null = null
export const onTourEnd = (f: (() => void) | null): void => void (undoStep = f)
let fallback = '#search'

/** Begin (or replay) the tour from step 1. Focus returns to the current element when it ends. */
/** `back`: where focus lands when the opener is gone (Help and the palette close as the tour starts). */
export function startTour(back = '#search'): void {
  fallback = back
  opener = document.activeElement
  useTourStore.setState({ status: 'active', step: 0 })
}

/** First run only: starts when the tour was never seen. */
export function autoStartTour(): void {
  if (useTourStore.getState().status === 'unseen') startTour()
}

export const goTo = (step: number): void => useTourStore.setState({ step: Math.min(Math.max(step, 0), last) })

export function endTour(status: 'done' | 'skipped'): void {
  // first: a drawer the step opened closes in this same update, so it never turns modal and takes focus (review I4)
  undoStep?.()
  undoStep = null
  useTourStore.setState({ status, step: 0 })
  try {
    localStorage.setItem(KEY, JSON.stringify({ status }))
  } catch {
    /* storage blocked: the tour may show again next visit */
  }
  // the opener may be gone (Help and the palette close as the tour starts): fall back to their usual triggers
  const back = opener instanceof HTMLElement && opener.isConnected && opener !== document.body && !opener.closest('dialog:not([open])') ? opener : document.querySelector<HTMLElement>(fallback)
  back?.focus()
  opener = null
}

/** A library is open and working: a source that failed to open, conflicts or a lock keep the tour waiting. */
export const tourReady = (o: { hasSource: boolean; ready: boolean; sample: boolean; status: string }): boolean =>
  o.hasSource && o.ready && !o.sample && !['locked', 'error', 'offline', 'conflict'].includes(o.status)
