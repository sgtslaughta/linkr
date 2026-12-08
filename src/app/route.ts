import { useMemo, useSyncExternalStore } from 'react'
import { isSafeIcon } from '../model/iconUrl'
import { isSafeUrl, trimTrail } from '../model/url'
import { pageUrl } from './pageUrl'

export interface AddDraft {
  url: string
  title: string
  desc: string
  preview: string
  icon: string
  rejected: boolean
  /** Sent by the bookmarklet (it always carries `desc` and `icon`), not a share target. */
  bookmarklet?: boolean
}

export type Route =
  | { kind: 'home' }
  | { kind: 'go'; q: string }
  | { kind: 'add'; draft: AddDraft }
  | { kind: 'setup' }
  | { kind: 'help'; topic: string; page?: true } // '' is the index; page: a topic on the full help page (`#/help/<id>?page`)
  | { kind: 'settings'; section: string } // `#/settings/<section>`: Settings over the library ('' its first section)

// C0, DEL, C1 controls and bidi overrides/isolates.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g
const HTTP = /^https?:\/\//i

/** Truncate to max UTF-16 units without splitting a surrogate pair. */
function cap(s: string, max: number): string {
  if (s.length <= max) return s
  const last = s.charCodeAt(max - 1)
  return s.slice(0, last >= 0xd800 && last <= 0xdbff ? max - 1 : max)
}
const clean = (s: string | null, max: number) => cap((s ?? '').replace(CONTROL, ''), max)
const imgUrl = (s: string | null) => {
  const v = (s ?? '').trim()
  return HTTP.test(v) && isSafeUrl(v) ? v : ''
}

/** A small raster data: icon, or an http(s) one on the link's own origin (the bookmarklet is untrusted too). */
const iconUrl = (s: string | null, linkUrl: string) => {
  const v = (s ?? '').trim()
  return isSafeIcon(v, linkUrl) ? v : ''
}

/** Route params are untrusted: every URL is validated, never navigated to. */
export function sanitizeDraft(p: URLSearchParams): AddDraft {
  let raw = (p.get('url') ?? '').trim()
  if (!raw) {
    const m = /https?:\/\/\S+/i.exec(p.get('text') ?? '')?.[0] ?? ''
    raw = trimTrail(cap(m, 2048)) // cap first: trimTrail is O(n²) on closers
  }
  raw = cap(raw, 2048)
  const ok = raw !== '' && isSafeUrl(raw)
  return {
    url: ok ? raw : '',
    title: clean(p.get('title'), 300),
    desc: clean(p.get('desc'), 1000),
    preview: imgUrl(p.get('preview')),
    icon: iconUrl(p.get('icon'), ok ? raw : ''),
    rejected: raw !== '' && !ok,
    bookmarklet: p.has('desc') && p.has('icon'),
  }
}

export function parseRoute(loc: { search: string; hash: string }): Route {
  const go = new URLSearchParams(loc.search).get('go')
  if (go !== null) return { kind: 'go', q: clean(go, 256) }
  const h = loc.hash.replace(/^#/, '')
  const qi = h.indexOf('?') // first '?' only: later ones belong to nested URLs
  const path = qi < 0 ? h : h.slice(0, qi)
  // A GET share target (PWA) delivers its fields in the query string, before the #/add hash.
  const p = new URLSearchParams(qi < 0 ? (h === '/add' ? loc.search : '') : h.slice(qi + 1))
  if (path === '/go') return { kind: 'go', q: clean(p.get('q'), 256) }
  if (path === '/add') return { kind: 'add', draft: sanitizeDraft(p) }
  if (path === '/setup') return { kind: 'setup' }
  const help = /^\/help(?:\/([a-z0-9-]{1,64}))?$/.exec(path)
  if (help) return { kind: 'help', topic: help[1] ?? '', ...(help[1] && p.has('page') ? { page: true as const } : {}) }
  const settings = /^\/settings(?:\/([a-z-]{1,32}))?$/.exec(path)
  if (settings) return { kind: 'settings', section: settings[1] ?? '' }
  return { kind: 'home' }
}

/** After a share-target launch (`?title=…#/add`), move the fields into the hash so reloads and Back stay on one URL form. */
export function cleanShareUrl(): void {
  if (location.search && location.hash === '#/add' && !new URLSearchParams(location.search).has('go'))
    history.replaceState(null, '', pageUrl(`#/add?${location.search.slice(1)}`, ''))
}

const key = () => location.search + location.hash
function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb)
  window.addEventListener('popstate', cb)
  return () => {
    window.removeEventListener('hashchange', cb)
    window.removeEventListener('popstate', cb)
  }
}

export function useRoute(): Route {
  // String snapshot has stable identity; memoise the parse on it.
  const k = useSyncExternalStore(subscribe, key)
  return useMemo(() => {
    const i = k.indexOf('#')
    return parseRoute(i < 0 ? { search: k, hash: '' } : { search: k.slice(0, i), hash: k.slice(i) })
  }, [k])
}

export function navigate(hash: string, opts: { replace?: boolean } = {}): void {
  if (opts.replace || new URLSearchParams(location.search).has('go')) {
    // A ?go= param outranks the hash, so it must go. Other search params are
    // dropped deliberately.
    history.replaceState(null, '', pageUrl(hash, ''))
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    return
  }
  location.hash = hash
}
