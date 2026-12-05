import { useSyncExternalStore } from 'react'
import { isSafeUrl } from '../model/url'

export interface AddDraft {
  url: string
  title: string
  desc: string
  preview: string
  icon: string
  rejected: boolean
}

export type Route =
  | { kind: 'home' }
  | { kind: 'go'; q: string }
  | { kind: 'add'; draft: AddDraft }
  | { kind: 'setup' }

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g
const HTTP = /^https?:\/\//i

const clean = (s: string | null, max: number) => (s ?? '').replace(CONTROL, '').slice(0, max)
const imgUrl = (s: string | null) => {
  const v = (s ?? '').trim()
  return HTTP.test(v) && isSafeUrl(v) ? v : ''
}

/** Route params are untrusted: every URL is validated, never navigated to. */
export function sanitizeDraft(p: URLSearchParams): AddDraft {
  let raw = (p.get('url') ?? '').trim()
  if (!raw) raw = /https?:\/\/\S+/i.exec(p.get('text') ?? '')?.[0] ?? ''
  const ok = raw !== '' && isSafeUrl(raw)
  return {
    url: ok ? raw : '',
    title: clean(p.get('title'), 300),
    desc: clean(p.get('desc'), 1000),
    preview: imgUrl(p.get('preview')),
    icon: imgUrl(p.get('icon')),
    rejected: raw !== '' && !ok,
  }
}

export function parseRoute(loc: { search: string; hash: string }): Route {
  const go = new URLSearchParams(loc.search).get('go')
  if (go !== null) return { kind: 'go', q: go }
  const [path, query = ''] = loc.hash.replace(/^#/, '').split('?', 2) as [string, string?]
  const p = new URLSearchParams(query)
  if (path === '/go') return { kind: 'go', q: p.get('q') ?? '' }
  if (path === '/add') return { kind: 'add', draft: sanitizeDraft(p) }
  if (path === '/setup') return { kind: 'setup' }
  return { kind: 'home' }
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
  // Snapshot is a string so identity is stable; parse only on change.
  const k = useSyncExternalStore(subscribe, key)
  const i = k.indexOf('#')
  return parseRoute(i < 0 ? { search: k, hash: '' } : { search: k.slice(0, i), hash: k.slice(i) })
}

export function navigate(hash: string): void {
  if (hash === '#/' && location.search) {
    history.replaceState(null, '', location.pathname + '#/')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    return
  }
  location.hash = hash
}
