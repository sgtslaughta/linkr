import { isEncrypted } from '../crypto/crypto'
import { parseCollection } from '../model/yaml'
import { getActive, readCache } from '../storage/sources'
import { resolveGo } from './go'
import type { Route } from './route'

/** The one way a go-link leaves the app: replace, so Back skips the redirect page. Spied on in tests. */
export const WEB = /^https?:/i

export const nav ={ replace: (url: string) => location.replace(url) }

/**
 * Before React renders: redirect from the active source's plain cached copy, never the network.
 * The target comes only from the user's own library (resolveGo checks isSafeUrl), never from the query.
 * Encrypted, missing or broken caches give false; the app then loads normally. Never throws.
 * A miss parses the cache twice (here, then in openSource); one parse of a local file is cheap next to
 * coupling this pre-render path to the sync session.
 */
export async function tryFastGo(route: Route, go: (url: string) => void): Promise<boolean> {
  if (route.kind !== 'go') return false
  try {
    const id = await getActive()
    const cached = id ? await readCache(id) : null
    if (!cached || isEncrypted(cached.text)) return false
    const r = parseCollection(cached.text)
    if (!r.ok) return false
    const hit = resolveGo(r.collection, route.q)
    // Only web pages replace Linkr: mailto: would leave a blank tab, file: is blocked from the web. The app handles those.
    if (hit.kind !== 'redirect' || !WEB.test(hit.url)) return false
    go(hit.url)
    return true
  } catch {
    return false
  }
}
