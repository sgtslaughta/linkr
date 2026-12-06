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
    }
  }, [id])
  return loaded && loaded.id === id ? (loaded.url ?? undefined) : undefined
}

/**
 * The page background: fixed behind the shell, never interactive. Its values reach CSS only as custom
 * properties set through CSSOM on <html> (strict-CSP safe); data-bg turns panel grounds translucent.
 */
export function BackgroundLayer({ bg }: { bg: Background }) {
  const localUrl = useLocalUrl(bg.kind === 'local' ? bg.value : undefined)
  const vars = useMemo(() => backgroundVars(bg, localUrl), [bg, localUrl])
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
