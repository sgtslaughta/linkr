import { useModalStack } from '../kit/modalStack'

/** id of the one shared tooltip node; anchors reference it in aria-describedby only while it's shown. */
export const TIP_ID = 'lr-tooltip'

const NAV_KEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'])

/** The anchor that currently owns the shared node. */
export interface Owner {
  hide(): void
  tipEnter(e: PointerEvent): void
  tipLeave(e: PointerEvent): void
}
interface Shared {
  /** Last input modality: tooltips open on keyboard focus only, never on a click- or touch-focus. */
  modality: string
  owner: Owner | null
  node: HTMLDivElement | null
}

// On globalThis so a hot-reloaded module reuses the listeners and node instead of doubling them.
const g = globalThis as { __lrTooltip?: Shared }
export const shared: Shared =
  g.__lrTooltip ??
  (g.__lrTooltip = (() => {
    const s: Shared = { modality: 'mouse', owner: null, node: null }
    // From import, not first mount: an anchor may be focused before any Tooltip effect has run.
    if (typeof document !== 'undefined') {
      // Only a focus-moving key counts: focus that follows Enter, "?" or Ctrl+K (a dialog's autofocus) shows no tooltip,
      // so one Esc still closes the dialog.
      document.addEventListener('keydown', (e) => (s.modality = !e.metaKey && !e.ctrlKey && !e.altKey && NAV_KEYS.has(e.key) ? 'keyboard' : 'other'), true)
      document.addEventListener('pointerdown', (e) => (s.modality = e.pointerType || 'mouse'), true)
    }
    return s
  })())

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function node() {
  if (shared.node) return shared.node
  const t = Object.assign(document.createElement('div'), { id: TIP_ID, className: 'tooltip', hidden: true })
  t.setAttribute('role', 'tooltip')
  t.addEventListener('pointerenter', (e) => shared.owner?.tipEnter(e))
  t.addEventListener('pointerleave', (e) => shared.owner?.tipLeave(e))
  return (shared.node = t)
}

/**
 * Fill and show the shared node. It lives in the topmost open modal <dialog> (the top layer would
 * otherwise hide it), else the app root `[data-lr-root]` so themes apply, else <body>.
 */
export function showTip(label: string, shortcut?: string) {
  const t = node()
  const host = useModalStack.getState().stack.at(-1) ?? document.querySelector('[data-lr-root]') ?? document.body
  if (t.parentNode !== host) host.appendChild(t)
  const kbd = shortcut ? [Object.assign(document.createElement('kbd'), { textContent: shortcut })] : []
  t.replaceChildren(label, ...kbd)
  t.toggleAttribute('data-animate', !reduceMotion())
  t.hidden = false
  return t
}

export function hideTip() {
  if (shared.node) shared.node.hidden = true
}

/** Add or remove the shared id, keeping the anchor's own describedby ids. */
export function describe(el: Element, on: boolean) {
  const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((x) => x && x !== TIP_ID)
  if (on) ids.push(TIP_ID)
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '))
  else el.removeAttribute('aria-describedby')
}
