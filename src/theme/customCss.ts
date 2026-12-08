import type { SourceConfig } from '../storage/types'

/**
 * Custom CSS (spec §14): sanitized, scoped under [data-lr-root], and gated by consent for third-party
 * sources. The lexer follows the CSS tokenizer where it matters for scoping: strings (a raw newline ends
 * one), comments and unquoted url(...) tokens hide braces; backslashes outside strings are dropped.
 */

const MAX = 20000
type Tok = { t: 'str' | 'com' | 'url' | 'urlf' | 'at' | '{' | '}' | ';' | 'x'; s: string }

function lex(css: string): { toks: Tok[]; bad: boolean; esc: boolean } {
  const toks: Tok[] = []
  let bad = false
  let esc = false
  let x = ''
  const push = (t: Tok['t'], s: string) => {
    if (x) toks.push({ t: 'x', s: x })
    x = ''
    toks.push({ t, s })
  }
  for (let i = 0; i < css.length; ) {
    const c = css[i]
    const rest = css.slice(i)
    if (rest.startsWith('/*')) {
      const j = css.indexOf('*/', i + 2)
      if (j < 0) bad = true
      push('com', css.slice(i, j < 0 ? css.length : j + 2))
      i = j < 0 ? css.length : j + 2
    } else if (c === '"' || c === "'") {
      let j = i + 1
      while (j < css.length && css[j] !== c && css[j] !== '\n') j += css[j] === '\\' ? 2 : 1
      if (css[j] === c) j++
      else bad = true // unterminated: it would swallow what follows it
      push('str', css.slice(i, j))
      i = j
    } else if (/^url\(/i.test(rest) && !/[\w-]/.test(css[i - 1] ?? '')) {
      const q = /^url\(\s*(['"]?)/i.exec(rest)!
      if (q[1]) {
        push('urlf', rest.slice(0, 4))
        i += 4
        continue
      }
      let j = i + 4
      while (j < css.length && css[j] !== ')') j += css[j] === '\\' ? 2 : 1
      if (j >= css.length) bad = true
      push('url', css.slice(i, j + 1))
      i = j + 1
    } else if (c === '@' && /^@-?[a-z][\w-]*/i.test(rest)) {
      const m = /^@-?[a-z][\w-]*/i.exec(rest)![0]
      push('at', m)
      i += m.length
    } else if (c === '{' || c === '}' || c === ';') {
      push(c, c)
      i++
    } else if (c === '\\') {
      esc = true // an escape could spell url( or a brace the scanner can't see: drop it
      i++
    } else {
      x += c
      i++
    }
  }
  if (x) toks.push({ t: 'x', s: x })
  return { toks, bad, esc }
}

const SAFE_URL = /^(https:[^\s\\]*|data:image\/(png|jpeg|gif|webp|avif)[;,][^\s\\]*)$/i
const UNSAFE = /expression\(|javascript:|behavior:|-moz-binding/gi

/** Index after the block that starts at the first '{' from i (or after a ';' that comes first). */
function skipStatement(toks: Tok[], i: number): number {
  let depth = 0
  for (; i < toks.length; i++) {
    const t = toks[i].t
    if (t === ';' && depth === 0) return i + 1
    if (t === '{') depth++
    if (t === '}' && --depth <= 0) return i + 1
  }
  return i
}

const flatParens = (s: string) => {
  let out = s
  while (/\([^()]*\)/.test(out)) out = out.replace(/\([^()]*\)/g, '')
  return out
}

/**
 * Drop rules whose selector could reach outside the scope: '&' (e.g. ':not(&)', 'body:has(&)'), a leading
 * combinator ('~ *', 'a, + b'), and nested @scope rules.
 */
function dropUnsafeRules(toks: Tok[], problems: Set<string>): Tok[] {
  const out: Tok[] = []
  let start = 0 // where the current prelude starts in out
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i]
    if (tok.t === '{') {
      const pre = out.slice(start).filter((p) => p.t !== 'com')
      const at = pre.find((p) => p.t === 'at')
      const sel = pre.map((p) => (p.t === 'str' ? '""' : p.s)).join('')
      const bad = at ? /^@scope$/i.test(at.s) : sel.includes('&') || /(^|,)\s*[>~+]/.test(flatParens(sel))
      if (bad) {
        problems.add('Removed unsafe selector')
        out.length = start
        i = skipStatement(toks, i) - 1
        continue
      }
    }
    out.push(tok)
    if (tok.t === '{' || tok.t === '}' || tok.t === ';') start = out.length
  }
  return out
}

function pass(css: string, problems: Set<string>): string {
  let out = css
  while (out.search(UNSAFE) >= 0) {
    out = out.replace(UNSAFE, '')
    problems.add('Removed unsafe value')
  }
  const { toks: raw, esc } = lex(out)
  if (esc) problems.add('Removed unsafe value')
  const toks = dropUnsafeRules(raw, problems)
  const res: string[] = []
  let img = 0 // paren depth inside image-set( / -webkit-image-set(: its strings are URLs
  const text = (x: string) => {
    for (let k = 0; k < x.length; k++) {
      if (img === 0 && /^image-set\(/i.test(x.slice(k, k + 10))) {
        img = 1
        k += 9
      } else if (img > 0 && x[k] === '(') img++
      else if (img > 0 && x[k] === ')') img--
    }
    res.push(x)
  }
  for (let i = 0; i < toks.length; ) {
    const { t, s } = toks[i]
    const name = s.toLowerCase()
    if (t === '{' || t === '}' || t === ';') img = 0
    if (t === 'x') {
      if (s.includes('&')) problems.add('Removed unsafe selector')
      text(s.replaceAll('&', ''))
      i++
    } else if (t === 'str' && img > 0 && !SAFE_URL.test(s.slice(1, -1))) {
      problems.add('Removed url(...)')
      res.push('none')
      i++
    } else if (t === 'at'&& /^@(import|charset|namespace)$/.test(name)) {
      problems.add('Removed @import')
      i = skipStatement(toks, i)
    } else if (t === 'at' && name === '@font-face') {
      problems.add('Fonts must come from the app')
      i = skipStatement(toks, i)
    } else if (t === 'url') {
      const ok = SAFE_URL.test(s.slice(4, -1).trim())
      if (!ok) problems.add('Removed url(...)')
      res.push(ok ? s : 'none')
      i++
    } else if (t === 'urlf') {
      // url( <ws> "string" <ws> ) — anything else is not a URL we keep
      const ws = (k: number) => (toks[k]?.t === 'x' && /^\s*$/.test(toks[k].s) ? k + 1 : k)
      const k = ws(i + 1)
      const str = toks[k]?.t === 'str' ? toks[k].s : null
      const close = toks[ws(k + 1)]
      const end = str !== null && close?.t === 'x' ? /^\s*\)/.exec(close.s) : null
      if (str !== null && end && SAFE_URL.test(str.slice(1, -1))) {
        res.push(`url(${str})`)
      } else {
        problems.add('Removed url(...)')
        res.push('none')
      }
      // drop through the first ')' (or the next brace / ';', leaving it)
      let j = i + 1
      while (j < toks.length && !(toks[j].t === 'x' && toks[j].s.includes(')')) && !'{};'.includes(toks[j].t)) j++
      if (toks[j]?.t === 'x') {
        text(toks[j].s.slice(toks[j].s.indexOf(')') + 1))
        j++
      }
      i = j
    } else {
      res.push(s)
      i++
    }
  }
  return res.join('')
}

export function sanitizeCss(input: string): { css: string; problems: string[] } {
  if (input.length > MAX) return { css: '', problems: [`Custom CSS is limited to ${MAX} characters`] }
  const problems = new Set<string>()
  // CSS preprocessing: \r, \r\n and \f are newlines (so they end a string); NUL is U+FFFD.
  let css = input.replace(/\r\n?|\f/g, '\n').replaceAll('\0', '�')
  if (css.includes('<')) {
    css = css.replaceAll('<', '')
    problems.add('Removed "<"')
  }
  // Removing text can join neighbours into something new: repeat until nothing changes.
  for (let n = 0; ; n++) {
    const next = pass(css, problems)
    if (next === css) break
    css = next
    if (n > 8) return { css: '', problems: [...problems, 'Removed unsafe value'] }
  }
  const { toks, bad } = lex(css)
  let depth = 0
  for (const { t } of toks) {
    if (t === '{') depth++
    if (t === '}' && --depth < 0) break
  }
  if (bad || depth !== 0) return { css: '', problems: [...problems, 'Unbalanced braces'] }
  return { css, problems: [...problems] }
}

/** Sanitized CSS → '@keyframes…' hoisted + '@scope ([data-lr-root]) {…rest}': rule subjects stay inside the root. */
export function scopeCss(css: string): string {
  const { toks } = lex(css)
  const hoisted: string[] = []
  const rest: string[] = []
  for (let i = 0; i < toks.length; ) {
    if (toks[i].t === 'at' && /^@(-webkit-)?keyframes$/i.test(toks[i].s)) {
      const end = skipStatement(toks, i)
      hoisted.push(toks.slice(i, end).map((t) => t.s).join(''))
      i = end
    } else rest.push(toks[i++].s)
  }
  const body = rest.join('').trim()
  return [...hoisted, body && `@scope ([data-lr-root]) {${body}}`].filter(Boolean).join('\n')
}

/** Kept on this device. Every remote kind needs consent: a gist id, say, may be anyone's. */
const OWN = new Set<SourceConfig['kind']>(['idb', 'file'])

/** null = no source (the bundled sample / demo). CSS from a remote source needs this device's consent. */
export function cssAllowed(kind: SourceConfig['kind'] | null, hash: string, allowed: string[]): boolean {
  return kind === null || OWN.has(kind) || allowed.includes(hash)
}

export async function cssHash(css: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(css))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
