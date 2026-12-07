const GAP = 12
const EDGE = 8

/** Top-left for a card beside a target (below, above, right, left), or null when none fits without covering it. */
export function placeCard(r: { left: number; top: number; right: number; bottom: number }, w: number, h: number, vw: number, vh: number): { x: number; y: number } | null {
  const cx = Math.min(Math.max(r.left, EDGE), vw - w - EDGE)
  const cy = Math.min(Math.max(r.top, EDGE), vh - h - EDGE)
  const tries = [
    { x: cx, y: r.bottom + GAP },
    { x: cx, y: r.top - GAP - h },
    { x: r.right + GAP, y: cy },
    { x: r.left - GAP - w, y: cy },
  ]
  return tries.find((p) => p.x >= EDGE && p.y >= EDGE && p.x + w <= vw - EDGE && p.y + h <= vh - EDGE) ?? null
}
