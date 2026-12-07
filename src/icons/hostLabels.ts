/** Subdomain and suffix labels too common to name a brand (`play.foo.org` is not the "play" brand). */
export const GENERIC = new Set([
  'www', 'app', 'apps', 'play', 'docs', 'doc', 'api', 'blog', 'mail', 'web', 'cdn', 'static', 'dev', 'test', 'beta', 'm',
  'my', 'go', 'get', 'help', 'support', 'status', 'login', 'auth', 'admin', 'portal', 'wiki', 'git', 'ftp',
  'co', 'com', 'net', 'org', 'edu', 'gov', 'io', 'info', 'biz',
])

/** Spellings of a registrable label to look up: as is, hyphens joined, and without a `-lang` suffix (rust-lang -> rust). */
export function labelVariants(label: string): string[] {
  const out = [label, label.replace(/-/g, '')]
  const bare = label.replace(/-?lang$/, '')
  if (bare.length >= 3 && bare !== label) out.push(bare)
  return out
}

/** A two-letter label is a country code or similar: never a brand name. */
export const usable = (label: string): boolean => label.length > 2 && !GENERIC.has(label)
