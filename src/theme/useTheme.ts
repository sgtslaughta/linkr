import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { create } from 'zustand'
import { useLibrary } from '../store/library'
import { parseUrlParams } from '../urlParams'
import { applyTheme } from './apply'
import { DEVICE_THEME_EVENT, getDeviceTheme } from './device'
import { resolveTheme } from './resolve'
import type { ResolvedTheme, ThemeSettings, ThemeSlots } from './types'

const systemDark = () => !window.matchMedia?.('(prefers-color-scheme: light)').matches

const useThemeState = create<{ resolved: ResolvedTheme }>(() => ({
  resolved: resolveTheme({ settings: {}, device: null, url: null, systemDark: true }),
}))

/** Read-only selectors for components. */
export const useResolvedTheme = (): ResolvedTheme => useThemeState((s) => s.resolved)
export const useSlots = (): ThemeSlots => useThemeState((s) => s.resolved.slots)

/** prefers-color-scheme, live. */
function useSystemDark(): boolean {
  const [dark, setDark] = useState(systemDark)
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: light)')
    const on = () => setDark(!mq?.matches)
    mq?.addEventListener('change', on)
    return () => mq?.removeEventListener('change', on)
  }, [])
  return dark
}

/** undefined until idb answers. */
function useDeviceTheme(): ThemeSettings | null | undefined {
  const [device, setDevice] = useState<ThemeSettings | null>()
  useEffect(() => {
    let live = true
    const load = () => void getDeviceTheme().then((t) => live && setDevice(t))
    load()
    window.addEventListener(DEVICE_THEME_EVENT, load)
    return () => {
      live = false
      window.removeEventListener(DEVICE_THEME_EVENT, load)
    }
  }, [])
  return device
}

/** Mount once (Shell): resolves settings + device + system + URL and applies the result to <html>. */
export function useThemeController(): ResolvedTheme {
  const settings = useLibrary((s) => s.collection.settings.theme)
  // Until the library and device override are in, keep what main.tsx replayed: applying defaults now would flash.
  const pending = settings === useLibrary.getInitialState().collection.settings.theme
  const device = useDeviceTheme()
  const dark = useSystemDark()
  const url = useMemo(() => parseUrlParams(window.location.search).theme, [])
  const resolved = useMemo(() => resolveTheme({ settings, device: device ?? null, url, systemDark: dark }), [settings, device, url, dark])
  // Layout effect: applied before the browser paints the render that changed it.
  useLayoutEffect(() => {
    if (pending || device === undefined) return
    applyTheme(resolved)
    useThemeState.setState({ resolved })
  }, [resolved, pending, device])
  return resolved
}
