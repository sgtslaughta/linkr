import { pageUrl } from '../../app/pageUrl'

/**
 * History bookkeeping for `#/settings/<section>`. Each settings entry records in `history.state` how many entries
 * lie between it and the app entry below (`settingsDepth`), and whether the page itself landed on settings
 * (`landing`: nothing below it to leave for). Close goes back exactly that far, however the user got there:
 * browser Back and Forward inside Settings only move between entries that already carry their depth.
 */
interface Mark {
  settingsDepth: number
  landing?: true
}

export const markOf = (): Mark | null => {
  const s = history.state as Partial<Mark> | null
  return s && typeof s.settingsDepth === 'number' ? (s as Mark) : null
}

/** A settings entry just became current. A fresh one (pushed by a link) gets its depth from the entry before it. */
export function markEntry(before: Mark | null | undefined): Mark {
  const had = markOf()
  if (had) return had
  // before: the mark of the previous settings entry; null: the app was below; undefined: the page's own address
  const m: Mark = before === undefined ? { settingsDepth: 0, landing: true } : { settingsDepth: (before?.settingsDepth ?? 0) + 1, ...(before?.landing ? { landing: true as const } : {}) }
  history.replaceState({ ...(history.state as object | null), ...m }, '', pageUrl(location.hash))
  return m
}

const home = () => {
  history.replaceState(null, '', pageUrl(''))
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** Close: step back over every entry Settings pushed (no dead entry for Back). A landing entry stays below them, so
 *  it is replaced by the app's own address, or Back would open Settings again. */
export function dropSettingsHash(): void {
  if (!location.hash.startsWith('#/settings')) return
  const m = markOf()
  const n = m?.settingsDepth ?? 0
  if (n <= 0) return home()
  if (m?.landing) {
    // go() can be a no-op (nothing below): don't leave the listener waiting for a later, unrelated Back
    window.addEventListener('popstate', home, { once: true })
    setTimeout(() => window.removeEventListener('popstate', home), 1000)
  }
  history.go(-n)
}
