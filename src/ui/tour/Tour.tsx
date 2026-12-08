import { useEffect, useId, useLayoutEffect, useMemo, useRef, type KeyboardEvent } from 'react'
import { tipFor } from '../../help/tips'
import { useLibrary } from '../../store/library'
import { useModalStack } from '../kit/modalStack'
import { Tooltip } from '../tooltip/Tooltip'
import { HowItWorks } from '../welcome/HowItWorks'
import { codeText } from '../kit/codeText'
import { placeCard, revealTarget } from './tourPlace'
import { endTour, goTo, onTourEnd, useTour } from './tourStore'
import { TOUR_STEPS, resolveStep } from './tourSteps'

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
/** Laid out (display: none and missing targets have no boxes). */
const laid = (el: HTMLElement | null): el is HTMLElement => !!el && el.getClientRects().length > 0
const onScreen = (r: DOMRect) => r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight
/** Phones keep the groups in a drawer; the tour opens it for the nav step and closes it after. */
const drawerToggle = () => document.querySelector<HTMLButtonElement>('.top .menu[aria-expanded="false"]')

/**
 * The onboarding tour: a modal card over a scrim that dims all but the target and takes pointer clicks (P1-146).
 * Tab cycles the card's controls, Esc ends it. Waits while a modal dialog is open.
 */
export function Tour() {
  const { status, step } = useTour()
  const modal = useModalStack((s) => s.stack.length > 0)
  return status === 'active' && !modal ? <Card step={step} /> : null
}

function Card({ step }: { step: number }) {
  const s = TOUR_STEPS[step]
  const last = step === TOUR_STEPS.length - 1
  const id = useId()
  const card = useRef<HTMLDivElement>(null)
  const spot = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const shortcuts = useLibrary((x) => x.collection.settings.shortcuts)
  const search = tipFor('search', shortcuts).shortcut ?? ''
  // the target, or an alt that is on screen (phone overflow menu, demo chip…) with copy that fits it (R20)
  const at = useMemo(() => resolveStep(s), [s])

  // Each step: announce by focusing the heading; mark and scroll to the target; park the card beside it
  // (centered when there is no target or no room) and keep it there while the page scrolls, resizes or settles.
  // Written to the DOM: no state to re-render.
  useEffect(() => {
    heading.current?.focus()
  }, [step])
  useLayoutEffect(() => {
    const c = card.current!
    let el = at.el
    let drawer: HTMLElement | null = null
    if (s.target === 'nav' && el) {
      const t = drawerToggle()
      if (t && laid(t) && !onScreen(el.getBoundingClientRect())) {
        t.click()
        drawer = t
        onTourEnd(() => t.getAttribute('aria-expanded') === 'true' && t.click())
      }
    }
    const on = laid(el)
    const place = () => {
      const r = on ? el!.getBoundingClientRect() : null
      // a target inside a link card: park the tour card clear of the whole link card (P3-089), not over its title
      const host = on ? el!.closest('.tile, [role="row"]') : null
      const pr = host && onScreen(host.getBoundingClientRect()) ? host.getBoundingClientRect() : r
      const p = pr && r && onScreen(r) ? placeCard(pr, c.offsetWidth, c.offsetHeight, window.innerWidth, window.innerHeight) : null
      c.classList.toggle('centered', !p)
      c.style.setProperty('--tx', p ? `${p.x}px` : '')
      c.style.setProperty('--ty', p ? `${p.y}px` : '')
      // the scrim's hole: the target (4px clear of its ring), else none
      const hole = r && onScreen(r) ? [r.left - 4, r.top - 4, r.width + 8, r.height + 8] : null
      ;(['--sx', '--sy', '--sw', '--sh'] as const).forEach((k, i) => spot.current?.style.setProperty(k, hole ? `${hole[i]}px` : ''))
    }
    const ro = on && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null
    if (on) {
      el!.setAttribute('data-tour-active', '')
      revealTarget(el!, !reduced())
      ro?.observe(el!)
    }
    place()
    // follow transitions and smooth scrolls until the target holds still
    let raf = 0
    let still = 0
    let last = ''
    const settle = (n: number) => {
      place()
      const k = on ? JSON.stringify(el!.getBoundingClientRect()) : ''
      still = k === last ? still + 1 : 0
      last = k
      if (on && still < 3 && n < 60) raf = requestAnimationFrame(() => settle(n + 1))
    }
    if (on && typeof requestAnimationFrame !== 'undefined') raf = requestAnimationFrame(() => settle(0))
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      cancelAnimationFrame(raf)
      ro?.disconnect()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      el?.removeAttribute('data-tour-active')
      if (drawer) onTourEnd(null)
      // after the commit: a click inside React's cleanup phase is dropped
      const open = drawer
      if (open) queueMicrotask(() => open.getAttribute('aria-expanded') === 'true' && open.click())
      el = null
    }
  }, [at.el, s.target, step])

  // Esc ends the tour wherever focus fell (a press on plain page text leaves it on <body>); the card's own
  // onKeyDown stops its Esc first, so this runs only when focus is outside it (review p2T I1)
  useEffect(() => {
    const esc = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && endTour('skipped')
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])

  const next = () => (last ? endTour('done') : goTo(step + 1))
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const fromHeading = e.target === heading.current
    if (e.key === 'ArrowRight' || (e.key === 'Enter' && fromHeading)) next()
    else if (e.key === 'ArrowLeft') goTo(step - 1)
    else if (e.key === 'Escape') endTour('skipped')
    else if (e.key === 'Tab') {
      // a modal card: Tab and Shift+Tab wrap around its controls (the heading is focused only to announce a step)
      const f = [...card.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')]
      const i = f.indexOf(document.activeElement as HTMLElement)
      const to = e.shiftKey ? (i <= 0 ? f.at(-1) : null) : i === f.length - 1 ? f[0] : null
      if (!to) return
      to.focus()
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <>
      {/* mousedown: a click on the scrim keeps focus in the card */}
      <div className="tour-scrim" aria-hidden="true" onMouseDown={(e) => e.preventDefault()} />
      <div ref={spot} className="tour-spot" aria-hidden="true" />
      <div
        ref={card}
        className={`tour-card centered${s.intro ? ' wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1} // a press on the card's text keeps focus in the card, so its keys still work
        data-tour-card
        onKeyDown={onKey}
      >
        <p className="tour-n">{step + 1} of {TOUR_STEPS.length}</p>
        <h2 id={id} ref={heading} tabIndex={-1}>{at.title}</h2>
        {s.intro && <HowItWorks />}
        <p className="tour-body">{codeText(at.body.replace('{search}', search).replace('{count}', String(TOUR_STEPS.length)))}</p>
        <div className="tour-acts">
          <Tooltip label="Close the tour; replay it from Help">
            <button type="button" className="btn" onClick={() => endTour('skipped')}>Skip tour</button>
          </Tooltip>
          <span className="grow" />
          {step > 0 && (
            <Tooltip label="Go to the previous step">
              <button type="button" className="btn" onClick={() => goTo(step - 1)}>Back</button>
            </Tooltip>
          )}
          <Tooltip label={last ? 'Close the tour' : 'Go to the next step'}>
            <button type="button" className="btn pri" onClick={next}>{last ? 'Finish' : 'Next'}</button>
          </Tooltip>
        </div>
      </div>
    </>
  )
}
