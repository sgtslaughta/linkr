import { terms } from './search'
import type { HelpTopic } from './types'

export { terms }

/** Markdown source as reading text: links keep their label, headings end as a sentence, figures and fences go.
 *  Code spans keep their backticks, so they still render as code (Q1). */
export function plain(md: string): string {
  return md
    .replace(/^!\[[^\]]*\]\([^)]*\)$/gm, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s*#+\s+(.*?)[.:]?$/gm, '$1.') // a heading reads as its own sentence
    .replace(/^\s*(-|\d+\.)\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** A topic's summary: its own, else the first sentence of its first paragraph (headings, lists and figures skipped). */
export function summary(t: HelpTopic): string {
  if (t.summary) return t.summary
  const para = t.body.split(/\n\s*\n/).find((p) => !/^\s*(#|-|\d+\.|!\[|```)/.test(p)) ?? t.body
  const text = plain(para)
  return (/^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text).replace(/:$/, '.')
}

/** Where a term starts a word in `text` (lower case), or -1. */
const wordAt = (low: string, w: string) => low.search(new RegExp(`(?<![\\p{L}\\p{N}])${w}`, 'u'))

/** The line a search result shows: from the start of the sentence holding the first term (or a word start when that
 *  sentence began long before), about `room` characters; else the summary. */
export function snippet(t: HelpTopic, q: string, room = 110): string {
  const text = plain(t.body)
  const low = text.toLowerCase()
  const at = Math.min(...terms(q).map((w) => wordAt(low, w)).filter((i) => i >= 0))
  if (!Number.isFinite(at)) return summary(t)
  const sentence = Math.max(text.lastIndexOf('. ', at), text.lastIndexOf('? ', at), text.lastIndexOf('! ', at))
  const from = sentence >= 0 && at - sentence < room * 0.6 ? sentence + 2 : at - sentence >= room * 0.6 ? text.lastIndexOf(' ', at - 20) + 1 : 0
  const cut = text.indexOf(' ', Math.max(from + room, at + 20))
  const end = cut < 0 ? text.length : cut
  let s = text.slice(from, end)
  // keep code spans whole: a cut inside one reopens or closes it
  if ((text.slice(0, from).split('`').length - 1) % 2) s = '`' + s
  if ((s.split('`').length - 1) % 2) s += '`'
  return `${from > 0 && sentence + 2 !== from ? '…' : ''}${s}${end < text.length ? '…' : ''}`
}

/** `text` split around the terms where they start a word, case kept: odd-indexed parts are the matches. */
export function split(text: string, q: string): string[] {
  const ws = terms(q)
  return ws.length ? text.split(new RegExp(`(?<![\\p{L}\\p{N}])(${ws.join('|')})`, 'iu')) : [text]
}
