import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { BG_VARS, backgroundVars, loadLocalBackground, revokeLocalBackground } from '../theme/background'
import type { Background } from '../theme/types'

/** This device's object URL for a local background id; revoked when the id changes or on unmount. */
function useLocalUrl(id: string | undefined): string | undefined {
  const [loaded, setLoaded] = useState<{ id: string; url: string | null } | null>(null)
  useEffect(() => {
    if (!id) return
    let live = true
    let url: string | null = null
    void loadLocalBackground(id).then((u) => {
      if (!live) {
        if (u) revokeLocalBackground(u)
        return
      }
      url = u
      setLoaded({ id, url: u }) // null: not on this device, shows nothing (no error)
    })
    return () => {
      live = false
      if (url) revokeLocalBackground(url)
      setLoaded(null) // a revoked url is never rendered
    }
  }, [id])
  return loaded && loaded.id === id ? (loaded.url ?? undefined) : undefined
}

/**
 * The page background: fixed behind the shell, never interactive. Its values reach CSS only as custom
 * properties set through CSSOM on <html> (strict-CSP safe); data-bg turns panel grounds translucent.
 */
export function BackgroundLayer({ bg, base = bg }: { bg: Background; base?: Background }) {
  // `base` (the global background) owns the device image: its url lives while a group background is shown,
  // so switching back needs no reload (and never shows a revoked url).
  const localUrl = useLocalUrl(base.kind === 'local' ? base.value : undefined)
  const shown = bg.kind === 'local' && base.kind === 'local' && bg.value === base.value ? localUrl : undefined
  const vars = useMemo(() => backgroundVars(bg, shown), [bg, shown])
  const active = vars['--bg-layer'] !== 'none'
  useLayoutEffect(() => {
    if (!active) return
    const root = document.documentElement
    for (const k of BG_VARS) root.style.setProperty(k, vars[k])
    root.dataset.bg = 'on'
    return () => {
      for (const k of BG_VARS) root.style.removeProperty(k)
      delete root.dataset.bg
    }
  }, [vars, active])
  if (!active) return null
  return (
    <div className="lr-bg" aria-hidden="true">
      <div className="lr-bg-img" />
    </div>
  )
}
