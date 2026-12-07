import { isSafeUrl } from '../model/url'

/**
 * A small, linear markdown subset for link notes (§8): paragraphs, line breaks, `code`, **bold**, *em*,
 * bullet/numbered lists, [text](url) and bare http(s) URLs (links only when isSafeUrl). Everything else,
 * html included, stays literal text. Output is data for <Markdown>, which builds React elements: no innerHTML.
 * Each delimiter search is memoised, link URLs scan at most MAX_URL chars, and every position is scanned a bounded number of times, so
 * pathological input (thousands of unclosed markers) stays linear.
 */
export type Inline = string | { t: 'code'; text: string } | { t: 'b'; c: Inline[] } | { t: 'em'; c: Inline[] } | { t: 'a'; href: string; text: string }
export type Block = { t: 'p'; lines: Inline[][] } | { t: 'ul'; items: Inline[][] } | { t: 'ol'; start: number; items: Inline[][] }

const BULLET = /^\s{0,3}[-*+]\s+(.*)$/
const NUMBER = /^\s{0,3}(\d{1,9})[.)]\s+(.*)$/
const BARE = /https?:\/\/[^\s<>"`]+/y
const WORD = /[A-Za-z0-9]/
const PUNCT = /[.,;:!?'">]/

/** indexOf with memory: a later search from a position before the last hit reuses it (no rescans). */
function finder(s: string) {
  const memo = new Map<string, { from: number; at: number }>()
  return (tok: string, from: number): number => {
    const m = memo.get(tok)
    if (m && from >= m.from && (m.at === -1 || m.at >= from)) return m.at
    const at = s.indexOf(tok, from)
    memo.set(tok, { from, at })
    return at
  }
}

/** Trailing sentence punctuation off a bare URL; closers only while unbalanced (keeps `a_(b)`). Linear. */
function trimUrl(u: string): string {
  let open = 0
  let close = 0
  for (const c of u) {
    if (c === '(') open++
    else if (c === ')') close++
  }
  let end = u.length
  for (;;) {
    const c = u[end - 1]
    if (PUNCT.test(c)) end--
    else if (c === ')' && close > open) {
      close--
      end--
    } else break
  }
  return u.slice(0, end)
}

const MAX_URL = 1000
/** The `)` closing a link URL starting at `from`, allowing balanced `(…)` inside; -1 past MAX_URL or a newline. */
function urlEnd(s: string, from: number): number {
  let depth = 0
  for (let j = from, stop = Math.min(s.length, from + MAX_URL); j < stop; j++) {
    const c = s[j]
    if (c === '(') depth++
    else if (c === ')' && !depth--) return j
    else if (c === '\n') return -1
  }
  return -1
}

const blank = (c: string | undefined) => c === undefined || /\s/.test(c)

export function parseInline(s: string): Inline[] {
  const out: Inline[] = []
  const find = finder(s)
  let text = ''
  const push = (n: Inline) => {
    if (text) out.push(text)
    text = ''
    out.push(n)
  }
  let i = 0
  let bareFrom = 0 // a rejected bare-URL run is not rescanned from inside
  while (i < s.length) {
    const c = s[i]
    if (c === '`') {
      const end = find('`', i + 1)
      if (end > i + 1) {
        push({ t: 'code', text: s.slice(i + 1, end) })
        i = end + 1
        continue
      }
    } else if (c === '*' && s[i + 1] === '*') {
      const end = find('**', i + 2)
      if (end > i + 2 && !blank(s[i + 2])) {
        push({ t: 'b', c: parseInline(s.slice(i + 2, end)) })
        i = end + 2
        continue
      }
      text += '**'
      i += 2
      continue
    } else if (c === '*') {
      const end = find('*', i + 1)
      if (end > i + 1 && !blank(s[i + 1]) && !blank(s[end - 1])) {
        push({ t: 'em', c: parseInline(s.slice(i + 1, end)) })
        i = end + 1
        continue
      }
    } else if (c === '[') {
      const close = find(']', i + 1)
      if (close > i && s[close + 1] === '(') {
        const end = urlEnd(s, close + 2)
        const href = end > 0 ? s.slice(close + 2, end).trim() : ''
        // The innermost [ wins: `[a [b](u)` links "b".
        const inner = find('[', i + 1)
        if (href && (inner === -1 || inner > close) && isSafeUrl(href)) {
          push({ t: 'a', href, text: s.slice(i + 1, close) || href })
          i = end + 1
          continue
        }
      }
    } else if (c === 'h' && i >= bareFrom && !WORD.test(s[i - 1] ?? '')) {
      BARE.lastIndex = i
      const m = BARE.exec(s)
      const href = m && trimUrl(m[0])
      if (href && isSafeUrl(href)) {
        push({ t: 'a', href, text: href })
        i += href.length
        continue
      }
      if (m) bareFrom = i + m[0].length
    }
    text += c
    i++
  }
  if (text) out.push(text)
  return out
}

export function parseNotes(md: string): Block[] {
  const blocks: Block[] = []
  let para: Inline[][] | null = null
  let list: Extract<Block, { items: unknown }> | null = null
  for (const raw of md.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    const b = BULLET.exec(line)
    const n = b ? null : NUMBER.exec(line)
    if (b || n) {
      para = null
      const t = b ? 'ul' : 'ol'
      if (list?.t !== t) {
        list = b ? { t: 'ul', items: [] } : { t: 'ol', start: Number(n![1]), items: [] }
        blocks.push(list)
      }
      list.items.push(parseInline(b ? b[1] : n![2]))
      continue
    }
    list = null
    if (!line.trim()) {
      para = null
      continue
    }
    if (!para) {
      para = []
      blocks.push({ t: 'p', lines: para })
    }
    para.push(parseInline(line))
  }
  return blocks
}
