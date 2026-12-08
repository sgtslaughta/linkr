import { isSafeUrl, secureHost } from './url'
import type { Collection, Group, Id, Link } from './types'

/** One field's verdict: `fix` is a suggested replacement value offered as a button. */
export interface Check {
  error?: string
  warning?: string
  fix?: string
}

export const UNSAFE_URL = 'Only http, https, ftp, mailto and file links are allowed'
/** Not a web address at all: say what one looks like. */
export const NOT_A_URL = 'Check the address. Links look like https://example.com'
/** A mistyped http(s): htp, htps, ttps, hhttp, httpps… */
const nearHttp = (s: string) => s.length >= 3 && s.length <= 6 && /^h*t+p*s?$/.test(s) && s !== 'http' && s !== 'https'
/** "htp:/", "ttps://", or a right scheme missing its colon ("http//") */
const SCHEME_TYPO = /^([a-z]{3,6})(:\/*|\/\/+)/i
/** a host worth suggesting: labels with no empty one ("x.com", not ".com"), or localhost; an optional port */
const GOOD_HOST = /^(([\p{L}\d][\p{L}\d-]*\.)+[\p{L}\d-]+|localhost)(:\d+)?$/iu

/** "Did you mean https://…?" for a mistyped scheme; null when it isn't one. Never suggests credentials. */
function schemeTypo(s: string): Check | null {
  const m = SCHEME_TYPO.exec(s)
  const scheme = m?.[1].toLowerCase()
  if (!m || !scheme || !(nearHttp(scheme) || (!m[2].startsWith(':') && (scheme === 'http' || scheme === 'https')))) return null
  const rest = s.slice(m[0].length).replace(/^[^/?#@]*@/, '')
  const fix = `https://${rest}`
  const ok = !/\s/.test(rest) && isSafeUrl(fix) && GOOD_HOST.test(/^[^/?#]*/.exec(rest)![0])
  return ok ? { error: `Did you mean ${fix}?`, fix } : { error: NOT_A_URL }
}
export const SHORT_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const GIST_ID = /^[0-9a-f]{20,}$/i
const SCHEME = /^[a-z][a-z0-9+.-]*:/i
const HOST_PORT = /^[^/:\s]+:\d+(\/|$)/

/** A value the user didn't change is never blocked for a format rule (it may predate it): the error becomes a warning. */
const legacy = (c: Check, same: boolean): Check => (same && c.error ? { warning: c.error, ...(c.fix && { fix: c.fix }) } : c)
const SAFE_SCHEMES = new Set(['http', 'https', 'ftp', 'mailto', 'file'])

/** `stored`: the saved value, if any. */
export function validateUrl(v: string, stored?: string): Check {
  const s = v.trim()
  if (!s) return { error: 'Enter a URL' }
  const typo = schemeTypo(s)
  if (typo) return typo
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(s.replace(/[\t\n\r]/g, ''))?.[1].toLowerCase()
  if (scheme && !SAFE_SCHEMES.has(scheme) && !HOST_PORT.test(s)) return { error: UNSAFE_URL }
  if (/\s/.test(s)) return s === stored?.trim() ? { warning: 'This URL contains a space', fix: s.replace(/\s+/g, '%20') } : { error: 'This URL contains a space' }
  if (isSafeUrl(s)) return {}
  const guess = `https://${s}`
  return isSafeUrl(guess) && /^https:\/\/[^/?#]*(\.|localhost)/i.test(guess)
    ? { error: 'Add https:// to the start', fix: guess }
    : { error: NOT_A_URL }
}

const every = (gs: Group[]): Link[] => gs.flatMap((g) => [...g.links, ...every(g.groups)])

export function validateShort(v: string, c: Collection, selfId: Id | null, stored?: string): Check {
  const s = v.trim()
  if (!s) return {}
  const same = s === stored?.trim()
  if (s.length > 32) return legacy({ error: 'Use 32 characters or fewer' }, same)
  if (!SHORT_RE.test(s)) {
    const fix = s.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[-_]+|-+$/g, '')
    return legacy({ error: 'Use lowercase letters, numbers, - or _ only', ...(SHORT_RE.test(fix) && { fix }) }, same)
  }
  const links = every(c.groups)
  const dup = links.find((l) => l.id !== selfId && l.short === s)
  if (!dup) return {}
  // offer the first free "<name>-2", "<name>-3"… that fits the rules
  const taken = new Set(links.filter((l) => l.id !== selfId).map((l) => l.short))
  let n = 2
  while (taken.has(`${s}-${n}`)) n++
  const free = `${s.slice(0, 31 - String(n).length)}-${n}`
  return { error: `Shortname "${s}" is already used by ${dup.title}. Try "${free}"`, ...(SHORT_RE.test(free) && { fix: free }) }
}

export function validateTag(v: string): Check {
  const s = v.trim()
  if (!s) return {}
  const clean = s.replace(/^\/+|\/+$/g, '')
  if (clean.includes('//')) return { error: 'Remove the empty part between the slashes' }
  if (/\s/.test(clean)) return { error: 'Use - instead of spaces', fix: clean.replace(/\s+/g, '-') }
  return clean !== s ? { fix: clean } : {}
}

/** A comma-separated tag list: the first tag with a problem decides; its fix rewrites that tag in the list. */
export function validateTags(list: string, stored?: string): Check {
  const parts = list.split(',')
  for (let i = 0; i < parts.length; i++) {
    const c = legacy(validateTag(parts[i]), list.trim() === stored?.trim())
    if (c.error || c.warning || c.fix) return c.fix ? { ...c, fix: parts.map((p, j) => (j === i ? c.fix : p.trim())).filter(Boolean).join(', ') } : c
  }
  return {}
}

export function validateColor(v: string): Check {
  const s = v.trim()
  return !s || HEX_RE.test(s) ? {} : { error: 'Use a hex color like #1F3FFF' }
}

const token = (v: string, usual: RegExp, hint: string): Check => {
  const s = v.trim()
  if (!s) return { error: 'Paste a token' }
  if (s !== v) return { fix: s }
  return usual.test(s) ? {} : { warning: hint }
}
export const validateGithubToken = (v: string) => token(v, /^(github_pat_|ghp_|gho_|ghu_|ghs_|ghr_)/, 'GitHub tokens usually start with github_pat_ or ghp_')
export const validateGitlabToken = (v: string) => token(v, /^glpat-/, 'GitLab tokens usually start with glpat-')

/** A Gist id from an id or a pasted link (query and #file-… anchors dropped). */
export const gistIdOf = (s: string) => s.trim().split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? ''

export function validateGistId(v: string): Check {
  const s = v.trim()
  const bad = { error: 'Paste a Gist id or Gist URL' }
  if (!s) return bad
  if (GIST_ID.test(s)) return s === v ? {} : { fix: s }
  const id = gistIdOf(s)
  return /^https?:\/\//i.test(s) && GIST_ID.test(id) ? { fix: id } : bad
}

/** A host: https, or plain http for localhost only. */
export function validateHost(v: string): Check {
  const s = v.trim()
  if (!s) return {}
  const u = URL.canParse(s) ? new URL(s) : null
  if (u && (u.username || u.password)) return { error: 'Remove the user name and password from the address' }
  if (secureHost(s)) return {}
  if (SCHEME.test(s) && !HOST_PORT.test(s)) return { error: 'Use an https:// address' }
  return { error: 'Add https:// to the start', fix: `https://${s}` }
}

/** `confirm` omitted: only the length is judged. */
export function validatePassphrase(p: string, confirm?: string): Check {
  if (confirm !== undefined && p !== confirm) return { error: 'Passphrases don’t match' }
  return p && p.length < 12 ? { warning: 'Use at least 12 characters' } : {}
}
