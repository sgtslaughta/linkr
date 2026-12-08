import { useCallback, useSyncExternalStore } from 'react'
import type { ThemeId } from '../theme/types'
import { useResolvedTheme } from '../theme/useTheme'

export type FoldId = 'density' | 'appearance' | 'yaml' | 'sources' | 'add' | 'history' | 'demo'

/**
 * How the top bar gives way as the window narrows, one calm step at a time (search and + Link / + Group
 * never move). Nothing is ever lost: every folded tool lives on in the More menu, in a fixed order.
 *  1. Labels collapse to icons (tooltip + aria-label already): below 1500px / 1440px, forms.css.
 *  2. Lower-priority tools move into More, widest and least used first. Each folds when the window is
 *     `at` px or narrower (sized for Terminal Yellow, whose bar loses 240px to the nav): density, then
 *     Appearance, YAML, Sources, then the ▾ beside Add, and on phones Undo / Redo. Library stays: it is a menu already. Last, on the
 *     narrowest phones, the demo's "Get started" chip (never a shorter label: Q2, P2-017).
 *  3. The save status shortens to one word below 1600px, then to its dot (tooltip + aria-label) below 1020px: flows.css.
 * Side panels overlay the app (layout.css), so every step keys on the window width; the CSS steps are container
 * queries on <body>, the same width.
 * Keep the widths in step with the "top bar" notes in forms.css and flows.css; scripts/check-topbar.mjs sweeps them.
 */
export const FOLD_ORDER: { id: FoldId; at: number }[] = [
  { id: 'density', at: 1279 },
  { id: 'appearance', at: 1139 },
  { id: 'yaml', at: 1019 },
  { id: 'sources', at: 899 },
  // the ▾ beside Add (its Import and bookmarklet items move into More) goes before the labels run out of room
  { id: 'add', at: 479 },
  // phones: sized with room for one more 32px icon tool (a settings gear) beside Library and More (S21)
  { id: 'history', at: 459 },
  { id: 'demo', at: 379 },
]

/** Earlier folds for a theme whose bar has less room: Terminal Yellow's nav runs full height, so from 768 to 899px
 *  Undo / Redo and the ▾ beside Add fold too and the search keeps about 160px (it fell to 89px). From 900px the ▾ stays: the search is then about 135px. */
export const THEME_AT: Partial<Record<ThemeId, Partial<Record<FoldId, number>>>> = { 'terminal-yellow': { history: 899, add: 899 } }
const atOf = (t: { id: FoldId; at: number }, theme?: ThemeId) => (theme && THEME_AT[theme]?.[t.id]) || t.at

/** The tools folded into More at this window width (in this theme). */
export const foldedAt = (width: number, theme?: ThemeId): FoldId[] =>
  FOLD_ORDER.filter((t) => width <= atOf(t, theme)).map((t) => t.id)

const mqls = (theme: ThemeId) => FOLD_ORDER.map((t) => window.matchMedia?.(`(max-width: ${atOf(t, theme)}px)`))

/** Live set of folded tools in the current theme (empty where matchMedia is missing). */
export function useFolded(): Set<FoldId> {
  const theme = useResolvedTheme().id
  const subscribe = useCallback((cb: () => void) => {
    const list = mqls(theme)
    for (const m of list) m?.addEventListener('change', cb)
    return () => list.forEach((m) => m?.removeEventListener('change', cb))
  }, [theme])
  const snapshot = useCallback(() => {
    const list = mqls(theme)
    return FOLD_ORDER.filter((_, i) => list[i]?.matches).map((t) => t.id).join()
  }, [theme])
  const key = useSyncExternalStore(subscribe, snapshot, () => '')
  return new Set(key ? (key.split(',') as FoldId[]) : [])
}
