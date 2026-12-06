/** A card's on-screen position (its top-left corner). */
export type Box = { x: number; y: number }

/**
 * Up/Down in a row-major card grid: the card in the next row up or down nearest the current column,
 * read from the laid-out boxes so it follows the real column count (and lens buckets).
 * Stays put past the edges; nothing selected goes to the first card. With no layout (every box
 * at one point, as in jsdom) it steps by one.
 */
export function gridStep(boxes: Box[], i: number, dir: 1 | -1): number {
  if (i < 0 || !boxes[i]) return boxes.length ? 0 : -1
  const at = boxes[i]
  if (boxes.every((b) => b.x === at.x && b.y === at.y)) return Math.min(Math.max(i + dir, 0), boxes.length - 1)
  const beyond = boxes.map((b, j) => ({ b, j })).filter(({ b }) => (b.y - at.y) * dir > 1)
  if (!beyond.length) return i
  const rowY = dir > 0 ? Math.min(...beyond.map(({ b }) => b.y)) : Math.max(...beyond.map(({ b }) => b.y))
  const row = beyond.filter(({ b }) => Math.abs(b.y - rowY) <= 1)
  return row.reduce((best, c) => (Math.abs(c.b.x - at.x) < Math.abs(best.b.x - at.x) ? c : best)).j
}

/** The cards' boxes in a listbox, in DOM order (the order the Shell's key list walks). */
export const optionBoxes = (list: HTMLElement): Box[] =>
  [...list.querySelectorAll('[role=option]')].map((el) => {
    const r = el.getBoundingClientRect()
    return { x: r.left, y: r.top }
  })
