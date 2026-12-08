import { useCallback } from 'react'
import { useLibrary } from '../store/library'
import type { Group } from '../model/types'
import { tokenVar, type TokenKey } from '../theme/tokens'
import { toHex } from './kit/colorMath'

const MAX = 12
const THEME: TokenKey[] = ['tag1', 'tag2', 'tag3', 'tag4', 'accent']

const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || document.documentElement.style.getPropertyValue(name).trim()

/** The color picker's suggestions, read when it opens: the theme's tag colors and accent, then colors already used
 *  for tags, types and groups; deduped `#RRGGBB`, at most 12. */
export function useColorSuggestions(): () => string[] {
  return useCallback(() => {
    const { settings, groups } = useLibrary.getState().collection
    const walk = (gs: Group[]): string[] => gs.flatMap((g) => [g.color ?? '', ...walk(g.groups)])
    const all = [
      ...THEME.map((k) => cssVar(tokenVar(k))),
      ...Object.values(settings.tags).map((t) => t?.color ?? ''),
      ...settings.types.map((t) => t.color ?? ''),
      ...walk(groups),
    ]
    return [...new Set(all.map(toHex).filter((c): c is string => !!c))].slice(0, MAX)
  }, [])
}
