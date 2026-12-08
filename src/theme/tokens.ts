export const TOKEN_KEYS = [
  'bg', 'surface', 'fg', 'fg2', 'fg3', 'line', 'line2', 'line3', 'hover', 'sel', 'onSel', 'chip',
  'accent', 'onAccent', 'focus', 'ok', 'warn', 'bad', 'marker', 'nav', 'onNav', 'gridLine',
  'tag1', 'tag2', 'tag3', 'tag4', 'sans', 'mono', 'display', 'fontSize', 'tracking', 'weight', 'radius',
  'rowH', 'space', 'iconSize', 'cardW', 'borderW', 'shadow', 'surfaceAlpha', 'surfaceBlur',
] as const

export type TokenKey = (typeof TOKEN_KEYS)[number]
export type Tokens = Record<TokenKey, string>

/** camelCase -> CSS custom property; digits split: fg2 -> --fg-2, onAccent -> --on-accent. */
export function tokenVar(k: TokenKey): string {
  return '--' + k.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase()
}

const UNSAFE = /[;{}<>\\@]|\/\*|url\(|expression\(|image-set\(|src\(|javascript:/i

export function isSafeTokenValue(v: string): boolean {
  return v.length <= 200 && !UNSAFE.test(v)
}
