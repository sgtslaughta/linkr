import { isSafeUrl } from './url'
import type { Collection, Group, Id, Link } from './types'

/** One field's verdict: `fix` is a suggested replacement value offered as a button. */
export interface Check {
  error?: string
  warning?: string
  fix?: string
}

export const UNSAFE_URL = 'Only http, https, ftp, mailto and file links are allowed'
export const SHORT_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const GIST_ID = /^[0-9a-f]{20,}$/i
const SCHEME = /^[a-z][a-z0-9+.-]*:/i
const HOST_PORT = /^[^/:\s]+:\d+(\/|$)/

export function validateUrl(v: string): Check {
  const s = v.trim()
  if (!s) return { error: 'Enter a URL' }
  if (/\s/.test(s)) return { error: 'This URL contains a space' }
  if (isSafeUrl(s)) return {}
  if (SCHEME.test(s) && !HOST_PORT.test(s)) return { error: UNSAFE_URL }
  const guess = `https://${s}`
  return isSafeUrl(guess) && /^https:\/\/[^/?#]*(\.|localhost)/i.test(guess)
    ? { error: 'Add https:// to the start', fix: guess }
    : { error: UNSAFE_URL }
}

const every = (gs: Group[]): Link[] => gs.flatMap((g) => [...g.links, ...every(g.groups)])

export function validateShort(v: string, c: Collection, selfId: Id | null): Check {
  const s = v.trim()
  if (!s) return {}
  if (s.length > 32) return { error: 'Use 32 characters or fewer' }
  if (!SHORT_RE.test(s)) {
    const fix = s.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[-_]+|-+$/g, '')
    return { error: 'Use lowercase letters, numbers, - or _ only', ...(SHORT_RE.test(fix) && { fix }) }
  }
  const dup = every(c.groups).find((l) => l.id !== selfId && l.short === s)
  return dup ? { error: `Shortname "${s}" is already used by ${dup.title}` } : {}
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
export function validateTags(list: string): Check {
  const parts = list.split(',')
  for (let i = 0; i < parts.length; i++) {
    const c = validateTag(parts[i])
    if (c.error || c.warning || c.fix) return c.fix ? { ...c, fix: parts.map((p, j) => (j === i ? c.fix : p.trim())).filter(Boolean).join(', ') } : c
  }
  return {}
}

export function validateColor(v: string): Check {
  const s = v.trim()
  return !s || HEX_RE.test(s) ? {} : { error: 'Use a hex colour like #1F3FFF' }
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
  if (/^https:\/\/\S/.test(s) || /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(s)) return {}
  if (SCHEME.test(s) && !HOST_PORT.test(s)) return { error: 'Use an https:// address' }
  return { error: 'Add https:// to the start', fix: `https://${s}` }
}

/** `confirm` omitted: only the length is judged. */
export function validatePassphrase(p: string, confirm?: string): Check {
  if (confirm !== undefined && p !== confirm) return { error: 'Passphrases don’t match' }
  return p && p.length < 12 ? { warning: 'Use at least 12 characters' } : {}
}
