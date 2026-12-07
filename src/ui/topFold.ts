import { useCallback, useSyncExternalStore } from 'react'
import type { ThemeId } from '../theme/types'
import { useResolvedTheme } from '../theme/useTheme'

export type FoldId = 'density' | 'appearance' | 'yaml' | 'sources' | 'history' | 'demo'

/**
 * How the top bar gives way as the window narrows, one calm step at a time (search and + Link / + Group
 * never move). Nothing is ever lost: every folded tool lives on in the More menu, in a fixed order.
 *  1. Labels collapse to icons (tooltip + aria-label already): below 1500px / 1440px, forms.css.
 *  2. Lower-priority tools move into More, widest and least used first. Each folds when the window is
 *     `at` px or narrower (sized for Terminal Yellow, whose bar loses 240px to the nav): density, then
 *     Appearance, YAML, Sources, and on phones Undo / Redo. Library stays: it is a menu already. Last, on the
 *     narrowest phones, the demo's "Get started" chip (never a shorter label: Q2, P2-017).
 *  3. The save status shortens to one word below 1600px, then to its dot (tooltip + aria-label) below 1020px: flows.css.
 * Every width is the app's, not the window's: from 1280px a docked Appearance or Help panel takes its share (DOCK,
 * layout.css), and the CSS steps are container queries on the same "app" width.
 * Keep the widths in step with the "top bar" notes in forms.css and flows.css; scripts/check-topbar.mjs sweeps them.
 */
export const FOLD_ORDER: { id: FoldId; at: number }[] = [
  { id: 'density', at: 1279 },
  { id: 'appearance', at: 1139 },
  { id: 'yaml', at: 1019 },
  { id: 'sources', at: 899 },
  { id: 'history', at: 439 },
  { id: 'demo', at: 379 },
]

/** Earlier folds for a theme whose bar has less room: Terminal Yellow's nav runs full height, so from 768 to 899px
 *  Undo / Redo fold too and the search keeps about 160px (it fell to 89px). */
export const THEME_AT: Partial<Record<ThemeId, Partial<Record<FoldId, number>>>> = { 'terminal-yellow': { history: 899 } }
const atOf = (t: { id: FoldId; at: number }, theme?: ThemeId) => (theme && THEME_AT[theme]?.[t.id]) || t.at

/** Docked panel and side sheet widths (appearance.css, help.css, forms.css) and the window width from which the app gives that room up
 *  (layout.css): the folds then key on the app's width, window minus panel. */
export const DOCK = { appearance: 420, help: 440, sheet: 440 }
export const DOCK_FROM = 1280

const query = (at: number, dock: number) =>
  dock ? `(max-width: ${at}px), (min-width: ${DOCK_FROM}px) and (max-width: ${at + dock}px)` : `(max-width: ${at}px)`

/** The width the app has: the window, less a docked panel from DOCK_FROM. */
export const appWidth = (width: number, dock = 0) => (width >= DOCK_FROM ? width - dock : width)

/** The tools folded into More at this window width (in this theme), with `dock` px given to a docked panel. */
export const foldedAt = (width: number, theme?: ThemeId, dock = 0): FoldId[] =>
  FOLD_ORDER.filter((t) => appWidth(width, dock) <= atOf(t, theme)).map((t) => t.id)

const mqls = (theme: ThemeId, dock: number, own?: FoldId) =>
  FOLD_ORDER.map((t) => window.matchMedia?.(query(atOf(t, theme), t.id === own ? 0 : dock)))

/**
 * Live set of folded tools in the current theme (empty where matchMedia is missing). `dock`: a docked panel's width;
 * `own`: that panel's own button, which the dock never folds away (it was just pressed, and focus returns to it).
 */
export function useFolded(dock = 0, own?: FoldId): Set<FoldId> {
  const theme = useResolvedTheme().id
  const subscribe = useCallback((cb: () => void) => {
    const list = mqls(theme, dock, own)
    for (const m of list) m?.addEventListener('change', cb)
    return () => list.forEach((m) => m?.removeEventListener('change', cb))
  }, [theme, dock, own])
  const snapshot = useCallback(() => {
    const list = mqls(theme, dock, own)
    return FOLD_ORDER.filter((_, i) => list[i]?.matches).map((t) => t.id).join()
  }, [theme, dock, own])
  const key = useSyncExternalStore(subscribe, snapshot, () => '')
  return new Set(key ? (key.split(',') as FoldId[]) : [])
}
