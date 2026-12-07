import { cloneElement, useCallback, useEffect, useRef, useState, type ReactElement, type Ref } from 'react'
import { describe, hideTip, shared, showTip, type Owner } from './tipNode'
import { place, type Side } from './place'

const HOVER_MS = 500
const GRACE_MS = 100
const TEXT_ENTRY = 'textarea, input:not([type=range], [type=checkbox], [type=radio], [type=file], [type=button], [type=submit], [type=color])'

/** Keep the child's own ref working alongside ours. */
function setRef<T>(r: Ref<T> | undefined, node: T) {
  if (typeof r === 'function') return r(node)
  if (r) r.current = node
}

interface TooltipProps {
  /** Sentence case, ≤ 60 chars, no trailing period. Empty = no tooltip now (e.g. a reason that only applies while disabled): the anchor is marked data-tip="none". */
  label?: string
  /** Shown in a <kbd>, e.g. "A" or "Ctrl+K". */
  shortcut?: string
  side?: Side
  /** Rows in a roving list (tree items, nav rows): the name is already visible, and arrowing through them must not flash a tooltip or eat Esc. Hover only. */
  hoverOnly?: boolean
  /**
   * One element that accepts a ref and forwards DOM props (a button, link, input…). Give it a stable
   * ref (useRef/useCallback) if it has one: an inline callback ref is detached and re-attached each render.
   */
  children: ReactElement
}

/**
 * Shared tooltip (WCAG 1.4.13): opens at once on keyboard focus, after 500 ms of mouse hover, never on
 * touch; hoverable (100 ms grace to cross the gap); persistent until blur, pointer leave, Esc, scroll,
 * a click or any other key on the anchor (so Space/arrows/Esc belong to e.g. a keyboard drag).
 * Esc closes a hover tooltip only, keeping focus; a keyboard-focus tooltip closes and the Esc goes on (P3-041).
 *
 * Scale: anchors hold only listeners; ONE shared node (./tipNode) is filled and moved on show, and the
 * anchor's aria-describedby points at it only while shown (deviates from "always rendered": 10k rows).
 * The anchor's native `title` is lifted while hovered/focused so there's never a double tooltip.
 */
export function Tooltip({ label, shortcut, side = 'top', hoverOnly, children }: TooltipProps) {
  const [el, setEl] = useState<HTMLElement | null>(null)
  const latest = useRef({ label, shortcut })
  const refresh = useRef<(() => void) | null>(null)
  const childRef = (children.props as { ref?: Ref<HTMLElement> }).ref
  const ref = useCallback(
    (node: HTMLElement | null) => {
      setEl(node)
      return setRef(childRef, node)
    },
    [childRef],
  )

  // New copy while shown: refill and re-place.
  useEffect(() => {
    latest.current = { label, shortcut }
    refresh.current?.()
  }, [label, shortcut])

  useEffect(() => {
    if (!el) return
    const s = { hover: false, focus: false, via: 'hover', timer: 0, title: null as string | null }
    const clear = () => clearTimeout(s.timer)
    const isOpen = () => shared.owner === me

    const position = () => {
      const t = shared.node
      if (!isOpen() || !t) return
      const a = el.getBoundingClientRect()
      const p = place({ x: a.left, y: a.top, w: a.width, h: a.height }, { w: t.offsetWidth, h: t.offsetHeight }, side, { w: innerWidth, h: innerHeight })
      Object.assign(t.style, { left: `${p.x}px`, top: `${p.y}px` })
      t.dataset.side = p.side
    }
    const liftTitle = () => {
      if (s.title !== null || !el.hasAttribute('title')) return
      s.title = el.getAttribute('title')
      el.removeAttribute('title')
    }
    // Re-read first: if the parent re-rendered a new title meanwhile, keep that one.
    const restoreTitle = () => {
      if (s.title !== null && !el.hasAttribute('title')) el.setAttribute('title', s.title)
      s.title = null
    }
    const hide = () => {
      clear()
      s.hover = s.focus = false
      restoreTitle()
      if (!isOpen()) return
      shared.owner = null
      hideTip()
      describe(el, false)
      removeEventListener('keydown', onEsc, true)
      removeEventListener('scroll', onScroll, true)
      removeEventListener('resize', position)
    }
    const show = (via: 'hover' | 'focus') => {
      clear()
      if (!latest.current.label) return
      s.via = via
      if (isOpen()) return
      shared.owner?.hide()
      shared.owner = me
      showTip(latest.current.label ?? '', latest.current.shortcut)
      describe(el, true)
      position()
      addEventListener('keydown', onEsc, true)
      addEventListener('scroll', onScroll, true)
      addEventListener('resize', position)
    }
    const settle = () => {
      clear()
      if (!s.hover && !s.focus) s.timer = window.setTimeout(hide, GRACE_MS)
    }
    // Capture on window: runs before a dialog's Esc. A hover tooltip is the topmost layer: only it closes
    // (WCAG 1.4.13). One shown by keyboard focus closes and lets Esc go on, so "Close (Esc)" closes at once (P3-041).
    function onEsc(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      const passOn = s.via === 'focus' && s.focus && !s.hover
      if (!passOn) {
        e.preventDefault()
        e.stopPropagation()
      }
      hide()
    }
    // A hover tooltip would be left behind by scrolling; a focus one follows its anchor (focus scrolls it into view).
    function onScroll() {
      if (s.via === 'hover' && !s.focus) hide()
      else position()
    }
    const leave = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      s.hover = false
      settle()
    }
    const me: Owner = {
      hide,
      tipEnter: (e) => {
        if (e.pointerType === 'touch') return
        s.hover = true
        clear()
      },
      tipLeave: leave,
    }

    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      s.hover = true
      liftTitle()
      clear()
      if (!isOpen()) s.timer = window.setTimeout(() => show('hover'), HOVER_MS)
    }
    const focus = () => {
      // Text fields name themselves (label, placeholder) and take Esc/typing at once: hover only, never on focus.
      if (shared.modality !== 'keyboard' || hoverOnly || el.matches(TEXT_ENTRY)) return
      s.focus = true
      liftTitle()
      show('focus')
    }
    const blur = () => {
      s.focus = false
      if (!s.hover) hide()
    }
    // Any key but Esc acts on the anchor (Space picks up a drag, Enter activates): get out of the way.
    const key = (e: KeyboardEvent) => e.key === 'Escape' || hide()
    const on: [string, EventListener][] = [
      ['pointerenter', enter as EventListener],
      ['pointerleave', leave as EventListener],
      ['pointerdown', hide],
      ['keydown', key as EventListener],
      ['focus', focus],
      ['blur', blur],
    ]
    for (const [type, fn] of on) el.addEventListener(type, fn)
    refresh.current = () => {
      if (!isOpen()) return
      if (!latest.current.label) return hide()
      showTip(latest.current.label, latest.current.shortcut)
      position()
    }
    // Focused before we were listening (e.g. a dialog's autofocus in the same commit).
    if (document.activeElement === el) focus()
    return () => {
      for (const [type, fn] of on) el.removeEventListener(type, fn)
      refresh.current = null
      hide()
    }
  }, [el, side, hoverOnly])

  return cloneElement(children as ReactElement<Record<string, unknown>>, label ? { ref, 'data-tipped': '' } : { ref, 'data-tip': 'none' })
}
