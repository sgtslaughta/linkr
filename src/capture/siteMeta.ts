/**
 * Fill a link's title and description from the page itself. The request goes only to the link's own
 * address (no third-party service), without cookies or a referrer. It works when the site allows
 * cross-origin reads (CORS); otherwise it quietly returns null and the caller keeps its fallback.
 * The HTML is parsed in a detached document (no scripts run) and only text is taken from it.
 */
import { hostOf } from '../model/url'

export interface SiteMeta {
  title?: string
  description?: string
}

const TITLE_MAX = 300 // same caps as the bookmarklet (bookmarklet.ts)
const DESC_MAX = 1000
const BYTES_MAX = 512 * 1024
const TIMEOUT_MS = 5000

const isHttp = (url: string) => {
  try {
    return /^https?:$/.test(new URL(url.trim()).protocol)
  } catch {
    return false
  }
}
const tidy = (s: string | null | undefined, max: number) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/** The charset named in content-type; utf-8 when absent or unknown. */
function decoder(type: string | null): TextDecoder {
  const label = /charset=["']?([\w:.-]+)/i.exec(type ?? '')?.[1]
  try {
    return new TextDecoder(label)
  } catch {
    return new TextDecoder()
  }
}

/** First 512 KB of the body as text. */
async function readText(res: Response): Promise<string> {
  if (!res.body) return (await res.text()).slice(0, BYTES_MAX)
  const reader = res.body.getReader()
  const dec = decoder(res.headers.get('content-type'))
  let out = ''
  let size = 0
  while (size < BYTES_MAX) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    out += dec.decode(value, { stream: true })
  }
  void reader.cancel().catch(() => {})
  return out.slice(0, BYTES_MAX)
}

/**
 * `follow: false` (bulk) refuses redirects: a redirect is a request to a host nobody consented to, so it
 * counts as no data. The Add form follows them, but only for a URL the user typed or pasted.
 */
export async function fetchSiteMeta(url: string, signal: AbortSignal, { follow = true } = {}): Promise<SiteMeta | null> {
  if (!isHttp(url) || signal.aborted) return null
  const ac = new AbortController()
  const stop = () => ac.abort()
  signal.addEventListener('abort', stop)
  const timer = setTimeout(stop, TIMEOUT_MS)
  try {
    // security: a link's URL may come from a shared file and a GET can trigger an action on an intranet host (it is
    // sent before CORS can block the read). So: plain header-less GET, no cookies, referrer or cache; callers ask
    // consent first (bulk: per host, no redirects; Add: the URL the user typed, none for outside drafts with a query).
    const res = await fetch(url.trim(), { method: 'GET', mode: 'cors', cache: 'no-store', credentials: 'omit', redirect: follow ? 'follow' : 'manual', referrerPolicy: 'no-referrer', signal: ac.signal })
    if (!res.ok || !/^text\/html\b/i.test(res.headers.get('content-type') ?? '')) return null
    const doc = new DOMParser().parseFromString(await readText(res), 'text/html')
    const meta = (key: string) => doc.querySelector(`meta[name="${key}" i], meta[property="${key}" i]`)?.getAttribute('content')
    const title = tidy(doc.querySelector('title')?.textContent || meta('og:title'), TITLE_MAX)
    const description = tidy(meta('description') || meta('og:description'), DESC_MAX)
    if (!title && !description) return null
    return { ...(title && { title }), ...(description && { description }) }
  } catch {
    return null // CORS, offline, timeout, abort: all just "no data"
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
  }
}

const SKIP = /^(index(\.\w+)?|latest|\d+)$/i

/** A readable stand-in title: "docs.rs › tokio" (host without www, then the last meaningful path segment). */
export function titleFromUrl(url: string): string {
  if (!isHttp(url)) return ''
  const host = hostOf(url)
  const segs = new URL(url.trim()).pathname.split('/').filter((s) => s && !SKIP.test(s))
  const raw = segs.at(-1)
  if (!raw) return host
  let s = raw
  try {
    s = decodeURIComponent(raw)
  } catch {
    /* keep it as typed */
  }
  s = s.replace(/\.(html?|php|aspx?)$/i, '').replace(/[-_]+/g, ' ').trim()
  return s ? `${host} › ${s}`.slice(0, TITLE_MAX) : host
}
