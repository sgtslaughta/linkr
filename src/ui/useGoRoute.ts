import { useEffect, useRef } from 'react'
import { useSources } from '../storage/connect'
import { useLibrary } from '../store/library'
import { openPalette } from './usePalette'
import { resolveGo } from '../app/go'
import { nav } from '../app/goBoot'
import { navigate, type Route } from '../app/route'

/** Not a go-link (or unusable): the palette with the text typed in, and `?go=` dropped from the address. */
export function goToPalette(q: string): void {
  openPalette(q)
  navigate('#/')
}

/**
 * The slow go-link path (main.tsx's cache-only fast path missed): once a library has really loaded —
 * after boot, Welcome or the passphrase — and no dialog needs the user, redirect or fall back to the palette.
 */
export function useGoRoute(route: Route, dialogOpen: boolean): void {
  const ready = useSources((s) => s.ready)
  const hasSource = useSources((s) => !!s.activeId)
  const sample = useSources((s) => s.sample)
  const status = useLibrary((s) => s.status)
  const handled = useRef<Route | null>(null)
  const loaded = ready && hasSource && !sample && status !== 'idle' && status !== 'locked' && !dialogOpen

  useEffect(() => {
    if (route.kind !== 'go' || !loaded || handled.current === route) return
    handled.current = route
    const hit = resolveGo(useLibrary.getState().collection, route.q)
    if (hit.kind === 'redirect') nav.replace(hit.url)
    else goToPalette(hit.q)
  }, [route, loaded])
}
