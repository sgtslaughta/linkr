import { cloneElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { useModalStack } from '../kit/modalStack'
import { place, type Side } from './place'

const HOVER_MS = 500
const GRACE_MS = 100

// Last input modality: tooltips open on keyboard focus only, never on a click- or touch-focus.
// Tracked from import, not first mount: an anchor may be focused before any Tooltip effect has run.
let modality = 'mouse'
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => e.metaKey || e.ctrlKey || e.altKey || (modality = 'keyboard'), true)
  document.addEventListener('pointerdown', (e) => (modality = e.pointerType || 'mouse'), true)
}

/** Closes the one open tooltip. */
let closeOpen: (() => void) | null = null

/** Keep the child's own ref working alongside ours. */
function setRef<T>(r: Ref<T> | undefined, node: T) {
  if (typeof r === 'function') return r(node)
  if (r) r.current = node
}

const root = () => document.querySelector('[data-lr-root]') ?? document.body
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

interface TooltipProps {
  /** Sentence case, ≤ 60 chars, no trailing period. */
  label: string
  /** Shown in a <kbd>, e.g. "A" or "Ctrl+K". */
  shortcut?: string
  side?: Side
  /** One element that accepts a ref and forwards DOM props (a button, link, input…). */
  children: ReactElement
}

/**
 * Shared tooltip (WCAG 1.4.13): opens at once on keyboard focus, after 500 ms of mouse hover, never on
 * touch; hoverable (100 ms grace to cross the gap); persistent until blur, pointer leave, Esc or scroll.
 * Esc closes only the tooltip and keeps focus. Always in the DOM so `aria-describedby` reads it.
 * The anchor's native `title` is lifted while hovered/focused so there's never a double tooltip.
 */
export function Tooltip({ label, shortcut, side = 'top', children }: TooltipProps) {
  const id = useId()
  const [el, setEl] = useState<HTMLElement | null>(null)
  const [open, setOpen] = useState(false)
  const [host, setHost] = useState<Element | null>(null)
  const tip = useRef<HTMLDivElement>(null)
  // Pointer handlers for the tooltip itself; set by the anchor effect, bound to each (re)mounted tip node.
  const tipHandlers = useRef<{ enter(e: PointerEvent): void; leave(e: PointerEvent): void } | null>(null)
  const childRef = (children.props as { ref?: Ref<HTMLElement> }).ref
  const ref = useCallback(
    (node: HTMLElement | null) => {
      setEl(node)
      return setRef(childRef, node)
    },
    [childRef],
  )

  const position = useCallback(() => {
    const t = tip.current
    if (!el || !t || t.hidden) return
    const a = el.getBoundingClientRect()
    const p = place({ x: a.left, y: a.top, w: a.width, h: a.height }, { w: t.offsetWidth, h: t.offsetHeight }, side, { w: innerWidth, h: innerHeight })
    Object.assign(t.style, { left: `${p.x}px`, top: `${p.y}px` })
    t.dataset.side = p.side
  }, [el, side])

  useLayoutEffect(() => {
    if (open) position()
  }, [open, host, label, shortcut, position])

  useEffect(() => {
    if (!el) return
    const s = { hover: false, focus: false, open: false, via: 'hover', timer: 0, title: null as string | null }
    const clear = () => clearTimeout(s.timer)
    const liftTitle = () => {
      if (s.title !== null || !el.hasAttribute('title')) return
      s.title = el.getAttribute('title')
      el.removeAttribute('title')
    }
    const restoreTitle = () => {
      if (s.title !== null) el.setAttribute('title', s.title)
      s.title = null
    }
    const hide = () => {
      clear()
      s.hover = s.focus = false
      restoreTitle()
      if (closeOpen === hide) closeOpen = null
      if (!s.open) return
      s.open = false
      setOpen(false)
      setHost(null)
      removeEventListener('keydown', onKey, true)
      removeEventListener('scroll', onScroll, true)
      removeEventListener('resize', position)
    }
    const show = (via: 'hover' | 'focus') => {
      clear()
      s.via = via
      if (s.open) return
      if (closeOpen && closeOpen !== hide) closeOpen()
      closeOpen = hide
      s.open = true
      setHost(useModalStack.getState().stack.at(-1) ?? null)
      setOpen(true)
      addEventListener('keydown', onKey, true)
      addEventListener('scroll', onScroll, true)
      addEventListener('resize', position)
    }
    const settle = () => {
      clear()
      if (!s.hover && !s.focus) s.timer = window.setTimeout(hide, GRACE_MS)
    }
    // Capture on window: runs before a dialog's Esc, so only the topmost layer (this tooltip) closes.
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      hide()
    }
    // A hover tooltip would be left behind by scrolling; a focus one follows its anchor (focus scrolls it into view).
    function onScroll() {
      if (s.via === 'hover' && !s.focus) hide()
      else position()
    }

    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      s.hover = true
      liftTitle()
      clear()
      if (!s.open) s.timer = window.setTimeout(() => show('hover'), HOVER_MS)
    }
    const leave = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      s.hover = false
      settle()
    }
    const focus = () => {
      if (modality !== 'keyboard') return
      s.focus = true
      liftTitle()
      show('focus')
    }
    const blur = () => {
      s.focus = false
      if (s.hover) return
      hide()
    }
    const tipEnter = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !s.open) return
      s.hover = true
      clear()
    }
    tipHandlers.current = { enter: tipEnter, leave }
    const on: [EventTarget, string, EventListener][] = [
      [el, 'pointerenter', enter as EventListener],
      [el, 'pointerleave', leave as EventListener],
      [el, 'pointerdown', hide],
      [el, 'focus', focus],
      [el, 'blur', blur],
    ]
    for (const [target, type, fn] of on) target.addEventListener(type, fn)
    // Focused before we were listening (e.g. a dialog's autofocus in the same commit).
    if (document.activeElement === el) focus()
    return () => {
      for (const [target, type, fn] of on) target.removeEventListener(type, fn)
      tipHandlers.current = null
      hide()
    }
  }, [el, position])

  // The tip node is remounted when it moves between hosts (page root ↔ the open modal's top layer).
  useEffect(() => {
    const t = tip.current
    const enter = (e: PointerEvent) => tipHandlers.current?.enter(e)
    const leave = (e: PointerEvent) => tipHandlers.current?.leave(e)
    t?.addEventListener('pointerenter', enter)
    t?.addEventListener('pointerleave', leave)
    return () => {
      t?.removeEventListener('pointerenter', enter)
      t?.removeEventListener('pointerleave', leave)
    }
  }, [host])

  const described = [(children.props as { 'aria-describedby'?: string })['aria-describedby'], id].filter(Boolean).join(' ')
  return (
    <>
      {cloneElement(children as ReactElement<Record<string, unknown>>, { ref, 'aria-describedby': described })}
      {createPortal(
        <div ref={tip} id={id} role="tooltip" className="tooltip" hidden={!open} data-animate={reduceMotion() ? undefined : ''}>
          {label}
          {shortcut && <kbd>{shortcut}</kbd>}
        </div>,
        host ?? root(),
      )}
    </>
  )
}
