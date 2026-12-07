import { useSyncExternalStore } from 'react'

export type FoldId = 'density' | 'appearance' | 'yaml' | 'sources' | 'history'

/**
 * How the top bar gives way as the window narrows, one calm step at a time (search and + Link / + Group
 * never move). Nothing is ever lost: every folded tool lives on in the More menu, in a fixed order.
 *  1. Labels collapse to icons (tooltip + aria-label already): below 1500px / 1440px, forms.css.
 *  2. Lower-priority tools move into More, widest and least used first. Each folds when the window is
 *     `at` px or narrower (sized for Terminal Yellow, whose bar loses 240px to the nav): density, then
 *     Appearance, YAML, Sources, and on phones Undo / Redo. Library stays: it is a menu already.
 *  3. The save status shortens to one word below 1600px, then to its dot (tooltip + aria-label) below 1020px: flows.css.
 * Keep the widths in step with the "top bar" notes in forms.css and flows.css; scripts/check-topbar.mjs sweeps them.
 */
export const FOLD_ORDER: { id: FoldId; at: number }[] = [
  { id: 'density', at: 1279 },
  { id: 'appearance', at: 1139 },
  { id: 'yaml', at: 1019 },
  { id: 'sources', at: 899 },
  { id: 'history', at: 439 },
]

const query = (at: number) => `(max-width: ${at}px)`

/** The tools folded into More at this window width. */
export const foldedAt = (width: number): FoldId[] => FOLD_ORDER.filter((t) => width <= t.at).map((t) => t.id)

const mqls = () => FOLD_ORDER.map((t) => window.matchMedia?.(query(t.at)))
const snapshot = () => {
  const list = mqls()
  return FOLD_ORDER.filter((_, i) => list[i]?.matches).map((t) => t.id).join()
}

function subscribe(cb: () => void) {
  const list = mqls()
  for (const m of list) m?.addEventListener('change', cb)
  return () => list.forEach((m) => m?.removeEventListener('change', cb))
}

/** Live set of folded tools (empty where matchMedia is missing). */
export function useFolded(): Set<FoldId> {
  const key = useSyncExternalStore(subscribe, snapshot, () => '')
  return new Set(key ? (key.split(',') as FoldId[]) : [])
}
