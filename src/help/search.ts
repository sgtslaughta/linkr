import { HELP_TOPICS } from './topics'
import type { HelpTopic } from './types'

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

function score(t: HelpTopic, terms: string[]): number {
  const title = words(t.title)
  const keys = t.keywords.flatMap(words)
  const body = `${t.summary ?? ''} ${t.body}`.toLowerCase()
  let s = 0
  for (const q of terms) {
    if (title.some((w) => w.startsWith(q))) s += 3
    if (keys.some((w) => w.startsWith(q))) s += 2
    if (q.length > 1 && body.includes(q)) s += 1
  }
  return s
}

/** Title word-prefix 3, keyword 2, body 1 per term; ties keep HELP_TOPICS order; blank query returns all. */
export function searchHelp(q: string, topics: HelpTopic[] = HELP_TOPICS): HelpTopic[] {
  const terms = words(q)
  if (!terms.length) return topics
  return topics.map((t) => ({ t, s: score(t, terms) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.t)
}
