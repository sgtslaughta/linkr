import { contrast, luminance } from '../theme/contrast'

/** A brand hex on this ground, or the text colour when it would fall under 3:1 (unknown grounds keep the hex). */
export function brandInk(hex: string, ground: string): string {
  const c = contrast(`#${hex}`, ground)
  return c > 0 && c < 3 ? 'currentColor' : `#${hex}`
}

const mix = (hex: string, to: number, t: number): string =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + to * t).toString(16).padStart(2, '0')).join('')

/**
 * A letter avatar's square and letter: the hue, darkened on light grounds (lightened on dark ones) until the
 * square shows at 3:1, then whichever of near-black or white reads best on it.
 */
export function letterInk(hue: string, ground: string): { bg: string; fg: string } {
  const to = luminance(ground) > 0.18 ? 0 : 255
  let bg = hue
  for (let t = 0.1; contrast(ground, '#000000') > 0 && contrast(bg, ground) < 3 && t <= 1; t += 0.1) bg = mix(hue, to, t)
  const fg = contrast('#111111', bg) >= contrast('#ffffff', bg) ? '#111111' : '#ffffff'
  return { bg, fg }
}
