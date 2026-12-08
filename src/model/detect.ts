import { hostOf } from './url'
import type { Link, Settings, TypeDef } from './types'

/** Built-in link types, detected from the link's host when `link.type` is unset. */
export const BUILTIN_TYPES: TypeDef[] = [
  { id: 'article', name: 'Article', icon: 'lucide:newspaper', domains: ['medium.com', 'substack.com', 'dev.to'] },
  { id: 'video', name: 'Video', icon: 'lucide:play', domains: ['youtube.com', 'youtu.be', 'vimeo.com', 'twitch.tv'] },
  { id: 'repo', name: 'Repository', icon: 'lucide:git-branch', domains: ['github.com', 'gitlab.com', 'bitbucket.org', 'codeberg.org'] },
  { id: 'docs', name: 'Docs', icon: 'lucide:book-open', domains: ['developer.mozilla.org', 'docs.python.org', 'doc.rust-lang.org', 'docs.rs', 'readthedocs.io'] },
  { id: 'tool', name: 'Tool', icon: 'lucide:wrench', domains: ['figma.com', 'notion.so', 'regex101.com'] },
  { id: 'forum', name: 'Forum', icon: 'lucide:messages-square', domains: ['news.ycombinator.com', 'reddit.com', 'stackoverflow.com', 'stackexchange.com'] },
  { id: 'social', name: 'Social', icon: 'lucide:at-sign', domains: ['x.com', 'twitter.com', 'bsky.app', 'mastodon.social', 'linkedin.com'] },
  { id: 'shop', name: 'Shop', icon: 'lucide:shopping-cart', domains: ['amazon.com', 'ebay.com', 'etsy.com'] },
  { id: 'music', name: 'Music', icon: 'lucide:music', domains: ['spotify.com', 'soundcloud.com', 'bandcamp.com', 'music.apple.com'] },
]

/** Lowercase, trim, strip leading `www.` and `.`; empty results are dropped. */
function normalizeDomains(ds: string[] | undefined): string[] {
  const cleaned = (ds ?? [])
    .map((d) => d.trim().toLowerCase().replace(/^www\./, '').replace(/^\./, ''))
    .filter((d) => d.length > 0)
  return [...new Set(cleaned)]
}

/**
 * Built-ins merged with user types. A user type with a built-in id overrides
 * name/icon/color and unions its domains; new ids are appended in settings order.
 * Never mutates BUILTIN_TYPES or the settings input.
 */
export function allTypes(s: Settings): TypeDef[] {
  const out: TypeDef[] = BUILTIN_TYPES.map((t) => ({ ...t, domains: normalizeDomains(t.domains) }))
  for (const u of s.types) {
    const i = out.findIndex((t) => t.id === u.id)
    if (i === -1) {
      out.push({ ...u, domains: normalizeDomains(u.domains) })
      continue
    }
    const base = out[i]
    out[i] = {
      ...base,
      name: u.name,
      icon: u.icon ?? base.icon,
      color: u.color ?? base.color,
      domains: normalizeDomains([...(base.domains ?? []), ...(u.domains ?? [])]),
    }
  }
  return out
}

/** `d` matches host `h` when equal or a subdomain of `d`. */
function domainMatches(host: string, d: string): boolean {
  return host === d || host.endsWith('.' + d)
}

/** Explicit `link.type` wins; otherwise the type whose longest matching domain is longest. */
export function effectiveType(link: Link, s: Settings): string | undefined {
  if (link.type) return link.type
  const host = hostOf(link.url)
  if (!host) return undefined
  let best: string | undefined
  let bestLen = 0
  for (const t of allTypes(s)) {
    for (const d of t.domains ?? []) {
      if (d.length > bestLen && domainMatches(host, d)) {
        best = t.id
        bestLen = d.length
      }
    }
  }
  return best
}
