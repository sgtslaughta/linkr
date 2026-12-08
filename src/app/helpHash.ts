import { pageUrl } from './pageUrl'
// The panel shows `#/help/<id>` while a topic is open (replaceState: no history entry) and puts the
// previous hash back when it closes. `prev` is the hash to restore; null when the panel is not holding the URL.
let prev: string | null = null

const url = (hash: string) => pageUrl(hash)

/** Reflect the open topic in the address bar; a null id restores what was there before. */
export function syncHelpHash(topicId: string | null): void {
  const cur = location.hash
  if (topicId) {
    prev ??= cur.startsWith('#/help') || !cur ? '' : cur
    if (cur !== `#/help/${topicId}`) history.replaceState(null, '', url(`#/help/${topicId}`))
  } else if (prev !== null) {
    // Only undo our own hash: a link inside the panel may have moved on already.
    if (cur.startsWith('#/help/')) {
      history.replaceState(null, '', url(prev))
      window.dispatchEvent(new HashChangeEvent('hashchange')) // replaceState is silent; let the router catch up
    }
    prev = null
  }
}
