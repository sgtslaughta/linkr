import { useEffect, useRef } from 'react'
import { useSources } from '../storage/connect'
import { useLibrary } from '../store/library'
import { findLink } from '../model/tree'
import { toast } from './kit/toast'
import { openPalette } from './usePalette'
import { resolveGo } from '../app/go'
import { nav, WEB } from '../app/goBoot'
import { navigate, type Route } from '../app/route'

/** Leave the go route without a history entry, so Back leaves Linkr instead of re-running the go-link. */
const home = () => navigate('#/', { replace: true })

/** Not a go-link (or unusable): the palette with the text typed in, and `?go=` dropped from the address. */
export function goToPalette(q: string): void {
  openPalette(q)
  home()
}

/** A matched link: web pages replace Linkr; mailto: is handed off with Linkr kept; file: is shown, not opened. */
function follow(url: string, id: string): void {
  if (WEB.test(url)) return nav.replace(url)
  if (url.toLowerCase().startsWith('file:')) {
    const hit = findLink(useLibrary.getState().collection, id)
    if (hit) useLibrary.getState().select({ groupId: hit.group.id, linkId: id })
    toast('Linkr can’t open file: links from the web. Copy it instead.', {
      label: 'Copy',
      run: () => void navigator.clipboard.writeText(url).catch(() => toast.error('Couldn’t copy.')),
    })
  } else nav.replace(url) // mailto: and the like open their app; this page stays
  home()
}

/**
 * The slow go-link path (main.tsx's cache-only fast path missed): once a library has really loaded —
 * after boot, Welcome or the passphrase — and no dialog needs the user, follow the link or fall back to the palette.
 * A source that failed to open still resolves (its status explains why); the sample is never searched.
 */
export function useGoRoute(route: Route, dialogOpen: boolean): void {
  const ready = useSources((s) => s.ready)
  const hasSource = useSources((s) => !!s.activeId)
  const sample = useSources((s) => s.sample)
  const status = useLibrary((s) => s.status)
  const handled = useRef<Route | null>(null)
  const failed = status === 'error' || status === 'offline'
  const loaded = ready && hasSource && (!sample || failed) && status !== 'idle' && status !== 'locked' && !dialogOpen

  useEffect(() => {
    if (route.kind !== 'go' || !loaded || handled.current === route) return
    handled.current = route
    if (sample) return goToPalette(route.q)
    const hit = resolveGo(useLibrary.getState().collection, route.q)
    if (hit.kind === 'redirect') follow(hit.url, hit.id)
    else goToPalette(hit.q)
  }, [route, loaded, sample])
}
