/** Subdomain and suffix labels too common to name a brand (`play.foo.org` is not the "play" brand). */
export const GENERIC = new Set([
  'www', 'app', 'apps', 'play', 'docs', 'doc', 'api', 'blog', 'mail', 'web', 'cdn', 'static', 'dev', 'test', 'beta', 'm',
  'my', 'go', 'get', 'help', 'support', 'status', 'login', 'auth', 'admin', 'portal', 'wiki', 'git', 'ftp',
  'co', 'com', 'net', 'org', 'edu', 'gov', 'io', 'info', 'biz',
])

/** Spellings of a registrable label to look up: as is, and without a `-lang` suffix (rust-lang -> rust). */
export function labelVariants(label: string): string[] {
  const out = [label]
  const bare = label.replace(/-?lang$/, '')
  if (bare.length >= 3 && bare !== label) out.push(bare)
  return out
}

/** A two-letter label is a country code or similar: never a brand name. */
export const usable = (label: string): boolean => label.length > 2 && !GENERIC.has(label)

/** Two-part public suffixes: the registrable label sits one further left (bbc.co.uk -> bbc). */
const SLD = new Set([
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'me.uk', 'ltd.uk', 'plc.uk', 'co.jp', 'ne.jp', 'or.jp', 'ac.jp', 'co.kr', 'or.kr',
  'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au', 'co.nz', 'org.nz', 'co.za', 'org.za', 'co.in', 'net.in', 'org.in',
  'com.br', 'net.br', 'org.br', 'com.cn', 'net.cn', 'org.cn', 'com.tw', 'com.hk', 'com.sg', 'com.my', 'com.mx', 'com.ar',
  'go.jp', 'go.kr', 'ac.kr', 'ne.kr', 'go.id', 'ac.id', 'go.th', 'co.th', 'or.th', 'ac.th', 'com.tr', 'com.ua', 'co.il', 'co.id', 'or.id', 'com.pl', 'com.es', 'co.at', 'or.at', 'gv.at', 'com.ph', 'com.vn',
])
/** Names an intranet uses: their hosts never get a public brand's logo. */
const PRIVATE_TLD = new Set(['lan', 'local', 'localhost', 'internal', 'intranet', 'corp', 'home', 'private', 'test', 'invalid', 'example'])

/** A public host split into its registrable label and the subdomain labels left of it, or undefined for IPs and intranet names. */
export function splitHost(host: string): { label: string; subs: string[] } | undefined {
  const labels = host.toLowerCase().replace(/\.$/, '').split('.')
  if (labels.length < 2 || /^\d+$/.test(labels[labels.length - 1]) || host.includes(':')) return
  if (PRIVATE_TLD.has(labels[labels.length - 1])) return
  const sld = SLD.has(labels.slice(-2).join('.'))
  if (sld && labels.length < 3) return
  const i = labels.length - (sld ? 3 : 2)
  return { label: labels[i], subs: labels.slice(0, i) }
}

/** The registrable label of a public host (`www.github.com` -> `github`). */
export const registrableLabel = (host: string): string | undefined => splitHost(host)?.label
