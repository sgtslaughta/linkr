const GAP = 12
const EDGE = 8

/** Top-left for a card beside a target (below, above, right, left), or null when none fits without covering it. */
export function placeCard(r: { left: number; top: number; right: number; bottom: number }, w: number, h: number, vw: number, vh: number): { x: number; y: number } | null {
  const cx = Math.min(Math.max(r.left, EDGE), vw - w - EDGE)
  // beside a target the card rests at its lower end, clear of the top bar and the list toolbar
  const cy = Math.max(EDGE, Math.min(Math.max(r.top, Math.min(r.bottom, vh) - h - EDGE), vh - h - EDGE))
  const tries = [
    { x: cx, y: r.bottom + GAP },
    { x: cx, y: r.top - GAP - h },
    { x: r.right + GAP, y: cy },
    { x: r.left - GAP - w, y: cy },
  ]
  return tries.find((p) => p.x >= EDGE && p.y >= EDGE && p.x + w <= vw - EDGE && p.y + h <= vh - EDGE) ?? null
}
