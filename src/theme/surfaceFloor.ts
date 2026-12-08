import { contrast, mixOver } from './contrast'
import type { Tokens } from './tokens'

/** Worst-case backgrounds behind a translucent panel. */
const EXTREMES = ['#ffffff', '#000000']

/** Panel = surface at `a` over the image: text (4.5:1), focus ring and control borders (3:1) still pass. */
function readable(t: Tokens, a: number, x: string): boolean {
  const panel = mixOver(t.surface, x, a)
  const nav = mixOver(t.nav, x, a) // themes that remap the nav (Terminal Yellow) draw --on-nav on --nav
  if (!panel || !nav) return false
  return (
    contrast(t.fg, panel) >= 4.5 &&
    contrast(t.fg3, panel) >= 4.5 &&
    contrast(t.focus, panel) >= 3 &&
    contrast(t.line3, panel) >= 3 &&
    contrast(t.onNav, nav) >= 4.5
  )
}

/** Lowest surface alpha (in 0.01 steps) from which every higher alpha stays readable over any image; 1 if none. */
export function surfaceFloor(t: Tokens): number {
  let floor = 1
  for (let i = 100; i >= 0; i--) {
    if (!EXTREMES.every((x) => readable(t, i / 100, x))) break
    floor = i / 100
  }
  return floor
}

/** The resolved --surface-alpha: max(requested, this theme+mode's floor); an issue only when it clamps. */
export function clampSurfaceAlpha(t: Tokens, issues: string[]): string {
  const n = Number(t.surfaceAlpha)
  if (!Number.isFinite(n) || n > 1 || n < 0) {
    issues.push('Surface opacity invalid, using 100%')
    return '1'
  }
  const floor = surfaceFloor(t)
  if (n >= floor) return t.surfaceAlpha
  issues.push(`Surface transparency limited to ${Math.round((1 - floor) * 100)}% so text stays readable`)
  return String(floor)
}
