import type { HelpTopic } from './types'

/** Markdown source as reading text: links keep their label, code its text, figures and markup go. */
export function plain(md: string): string {
  return md
    .replace(/^!\[[^\]]*\]\([^)]*\)$/gm, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`/g, '')
    .replace(/^\s*#+\s+(.*?)[.:]?$/gm, '$1.') // a heading reads as its own sentence
    .replace(/^\s*(-|\d+\.)\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** A topic's summary: the first sentence of its first paragraph (headings, lists and figures skipped). */
export function summary(t: HelpTopic): string {
  if (t.summary) return t.summary
  const para = t.body.split(/\n\s*\n/).find((p) => !/^\s*(#|-|\d+\.|!\[|```)/.test(p)) ?? t.body
  const text = plain(para)
  return (/^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text).replace(/:$/, '.')
}

/** The search terms worth marking (one-letter terms match too much body text). */
export const terms = (q: string) => q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1)

/** The line a search result shows: the body around the first term it holds, else the summary. */
export function snippet(t: HelpTopic, q: string, room = 90): string {
  const text = plain(t.body)
  const low = text.toLowerCase()
  const at = Math.min(...terms(q).map((w) => low.indexOf(w)).filter((i) => i >= 0))
  if (!Number.isFinite(at)) return summary(t)
  const from = Math.max(0, text.lastIndexOf(' ', Math.max(0, at - room / 3)) + 1)
  const cut = text.indexOf(' ', from + room)
  const end = cut < 0 ? text.length : cut
  return `${from > 0 ? '…' : ''}${text.slice(from, end)}${end < text.length ? '…' : ''}`
}

/** `text` split around the terms, case kept: odd-indexed parts are the matches (terms are letters and digits only). */
export function split(text: string, q: string): string[] {
  const ws = terms(q)
  return ws.length ? text.split(new RegExp(`(${ws.join('|')})`, 'iu')) : [text]
}
