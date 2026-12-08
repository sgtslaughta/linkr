/**
 * The first lines of markdown notes as plain text for a card: fences, images, html tags, headings,
 * list and quote markers and emphasis dropped; links keep their text. Lines join with ' · '.
 * Classes exclude their own opener, so unclosed runs (`[[[[`, `<<<<`) fail at once: linear time.
 */
export function notesSnippet(md: string | undefined, lines = 3): string {
  if (!md) return ''
  return md
    .replace(/```[\s\S]*?(```|$)/g, '')
    .split('\n')
    .map((l) =>
      l
        .replace(/!\[[^[\]]*\]\([^()]*\)/g, '')
        .replace(/\[([^[\]]*)\]\([^()]*\)/g, '$1')
        .replace(/<[^<>]*>/g, '')
        .replace(/^\s*(#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/, '')
        .replace(/[*_`~]+/g, '')
        .trim(),
    )
    .filter(Boolean)
    .slice(0, lines)
    .join(' · ')
}
