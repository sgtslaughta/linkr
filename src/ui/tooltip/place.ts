export type Side = 'top' | 'bottom' | 'left' | 'right'
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}
type Size = { w: number; h: number }

const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }
const PERPENDICULAR: Record<Side, Side[]> = { top: ['right', 'left'], bottom: ['right', 'left'], left: ['top', 'bottom'], right: ['top', 'bottom'] }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))

/**
 * Viewport-aware tooltip position (viewport coordinates). Prefers `side`, flips to the opposite
 * side, then to a perpendicular one, when the tip doesn't fit; finally shifts it inside `margin`.
 */
export function place(anchor: Rect, tip: Size, side: Side, viewport: Size, gap = 8, margin = 8): { x: number; y: number; side: Side } {
  const room: Record<Side, number> = {
    top: anchor.y - gap - margin,
    bottom: viewport.h - anchor.y - anchor.h - gap - margin,
    left: anchor.x - gap - margin,
    right: viewport.w - anchor.x - anchor.w - gap - margin,
  }
  const spare = (s: Side) => room[s] - (s === 'top' || s === 'bottom' ? tip.h : tip.w)
  const order = [side, OPPOSITE[side], ...PERPENDICULAR[side]]
  const best = order.find((s) => spare(s) >= 0) ?? order.reduce((a, b) => (spare(b) > spare(a) ? b : a))

  const cx = anchor.x + anchor.w / 2 - tip.w / 2
  const cy = anchor.y + anchor.h / 2 - tip.h / 2
  const raw = {
    top: { x: cx, y: anchor.y - gap - tip.h },
    bottom: { x: cx, y: anchor.y + anchor.h + gap },
    left: { x: anchor.x - gap - tip.w, y: cy },
    right: { x: anchor.x + anchor.w + gap, y: cy },
  }[best]
  return {
    x: clamp(raw.x, margin, Math.max(margin, viewport.w - margin - tip.w)),
    y: clamp(raw.y, margin, Math.max(margin, viewport.h - margin - tip.h)),
    side: best,
  }
}
