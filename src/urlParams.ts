import type { Mode, ThemeSettings } from './theme/types'

/** Panels a link may open directly; anything else is ignored. */
const SURFACES = ['help', 'tour'] as const
export type Surface = (typeof SURFACES)[number]

export interface UrlParams {
  theme: ThemeSettings | null
  demo: boolean
  surface: Surface | null
}

/** ?theme=<id>&mode=<mode>&demo=1&surface=<id>. Values pass through raw; resolveTheme validates and reports. */
export function parseUrlParams(search: string): UrlParams {
  const q = new URLSearchParams(search)
  const base = q.get('theme')
  const mode = q.get('mode')
  const theme: ThemeSettings = {}
  if (base) theme.base = base
  if (mode) theme.mode = mode as Mode
  return { theme: base || mode ? theme : null, demo: q.get('demo') === '1', surface: SURFACES.find((x) => x === q.get('surface')) ?? null }
}
