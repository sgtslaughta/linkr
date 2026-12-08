import { HELP_TOPICS } from './topics'
import type { HelpTopic } from './types'

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** Question words that say nothing about the topic ("how do I sync" is a search for "sync"). */
const STOP = new Set('a an and are can do does for how i in is it me my of on or the this to what when where which why with you your'.split(' '))

/** The words of a query worth matching: no stop words, nothing under 2 letters (else the words as typed). */
export function terms(q: string): string[] {
  const all = words(q)
  const kept = all.filter((w) => w.length > 1 && !STOP.has(w))
  return kept.length ? kept : all.filter((w) => w.length > 1)
}

/** Levenshtein distance, stopping early past `max`. */
function near(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (Math.min(...cur) > max) return false
    prev = cur
  }
  return prev[b.length] <= max
}

/** A typo of a word, or of its start: one edit from 4 letters, two from 7. */
function typo(q: string, ws: string[]): boolean {
  const max = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0
  if (!max) return false
  return ws.some((w) => [q.length - 1, q.length, q.length + 1].some((n) => n >= 3 && n <= w.length && near(q, w.slice(0, n), max)))
}

interface Index {
  title: string[]
  keys: string[]
  heads: string[]
  body: string[]
}
const cache = new WeakMap<HelpTopic, Index>()
function index(t: HelpTopic): Index {
  let i = cache.get(t)
  if (!i) {
    const heads = t.body.split('\n').filter((l) => /^#{2,}\s/.test(l))
    i = { title: words(t.title), keys: t.keywords.flatMap(words), heads: heads.flatMap(words), body: words(`${t.summary ?? ''} ${t.body}`) }
    cache.set(t, i)
  }
  return i
}

/** How well one term fits a topic: title 10, keyword 6, heading 4, body 1 (word starts); a typo of a title or keyword a bit less. */
function fit(i: Index, q: string): number {
  const has = (ws: string[]) => ws.some((w) => w.startsWith(q))
  if (has(i.title)) return 10
  if (has(i.keys)) return 6
  if (has(i.heads)) return 4
  if (typo(q, i.title)) return 8
  if (typo(q, i.keys)) return 5
  return has(i.body) ? 1 : 0
}

/**
 * Topics for a query, best first. Every term must match (a title or keyword hit outranks body text); only when no
 * topic holds them all do topics holding some show, most terms first. Ties keep reading order; blank returns all.
 */
export function searchHelp(q: string, topics: HelpTopic[] = HELP_TOPICS): HelpTopic[] {
  const ts = terms(q)
  if (!words(q).length) return topics
  const rows = topics.map((t) => {
    const fits = ts.map((w) => fit(index(t), w))
    return { t, n: fits.filter(Boolean).length, s: fits.reduce((a, b) => a + b, 0) }
  })
  const all = rows.filter((r) => r.n === ts.length && r.n > 0)
  const pick = all.length ? all : rows.filter((r) => r.n > 0)
  return pick.sort((a, b) => b.n - a.n || b.s - a.s).map((r) => r.t)
}
