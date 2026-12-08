import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { create } from 'zustand'
import { useLibrary } from '../store/library'
import { pageUrl } from '../app/pageUrl'
import { parseUrlParams } from '../urlParams'
import { applyTheme, rowDelta } from './apply'
import { readThemeCache, replayTheme, systemDark, writeThemeCache } from './cache'
import { DEVICE_THEME_EVENT, getDeviceTheme } from './device'
import { familyThemes, loadThemeFonts } from './fonts'
import { resolveTheme } from './resolve'
import { useCurrentPrefs } from '../views/viewPrefs'
import type { Layout, ResolvedTheme, ThemeSettings, ThemeSlots } from './types'

const useThemeState = create<{ resolved: ResolvedTheme }>(() => ({
  resolved: resolveTheme({ settings: {}, device: null, url: null, systemDark: true }),
}))

/** Set once "Use my saved theme" drops ?theme= / ?mode= from the address: the URL layer stops applying. */
export const useUrlTheme = create<{ dropped: boolean }>(() => ({ dropped: false }))

/** Remove ?theme= and ?mode= from the address (no reload) so the saved theme applies again. */
export function dropUrlTheme(): void {
  const q = new URLSearchParams(window.location.search)
  q.delete('theme')
  q.delete('mode')
  const rest = q.toString()
  window.history.replaceState(window.history.state, '', pageUrl(window.location.hash, rest ? `?${rest}` : ''))
  useUrlTheme.setState({ dropped: true })
}

/** main.tsx, before first render: apply the cached theme and seed the selectors with it (no flash). */
export function bootTheme(): void {
  const resolved = replayTheme()
  useThemeState.setState({ resolved })
  void loadThemeFonts(resolved.id) // fire-and-forget: a cached non-default theme shouldn't flash the fallback font
}

/** Read-only selectors for components. */
export const useResolvedTheme = (): ResolvedTheme => useThemeState((s) => s.resolved)
export const useSlots = (): ThemeSlots => useThemeState((s) => s.resolved.slots)
/** Row height token minus the theme's own, in px (0 at the default). */
export const useRowDelta = (): number => useThemeState((s) => rowDelta(s.resolved))
/** A px token's number (0 when it isn't one), e.g. useTokenPx('borderW'). */
export const useTokenPx = (k: 'iconSize' | 'borderW'): number => useThemeState((s) => Number.parseFloat(s.resolved.tokens[k]) || 0)
/** `base` px scaled by the Icon size token (16px is 1×). */
export function useIconPx(base: number): number {
  const k = useThemeState((s) => Number.parseFloat(s.resolved.tokens.iconSize) / 16)
  return Math.round(base * (k > 0 ? k : 1))
}

/** The selected group's layout override (Shell provides it around the list). */
export const GroupLayoutCtx = createContext<Partial<Layout> | undefined>(undefined)
/** The resolved layout with the selected group's override on top. */
export function useLayout(): Layout {
  const base = useThemeState((s) => s.resolved.layout)
  const over = useContext(GroupLayoutCtx)
  return useMemo(() => (over ? { ...base, ...over } : base), [base, over])
}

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

/** This device's theme override, live; undefined until idb answers. */
export function useDeviceTheme(): ThemeSettings | null | undefined {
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

/**
 * Mount once (Shell): resolves settings + device + system + URL and applies the result to <html>.
 * Until the library / device override load, their cached layers stand in, so nothing flashes to the default;
 * the cache is only rewritten from the real inputs.
 */
export function useThemeController(): ResolvedTheme {
  const lib = useLibrary((s) => s.collection.settings.theme)
  const pending = lib === useLibrary.getInitialState().collection.settings.theme
  const live = useDeviceTheme()
  const dark = useSystemDark()
  const readOnly = useLibrary((s) => s.readOnly)
  const session = useCurrentPrefs().density
  const [cache] = useState(() => readThemeCache() ?? { settings: {}, device: null })
  const [{ theme: fromUrl, demo }] = useState(() => parseUrlParams(window.location.search))
  const url = useUrlTheme((s) => s.dropped) ? null : fromUrl
  const settings = pending ? cache.settings : lib
  const device = live === undefined ? cache.device : live
  const resolved = useMemo(() => {
    const t = resolveTheme({ settings, device, url, systemDark: dark })
    const r = pending ? { ...t, customCss: '' } : t // the cache never supplies custom CSS
    return readOnly && session ? { ...r, layout: { ...r.layout, density: session } } : r
  }, [settings, device, url, dark, pending, readOnly, session])
  // Layout effect: applied before the browser paints the render that changed it.
  useLayoutEffect(() => {
    applyTheme(resolved)
    useThemeState.setState({ resolved })
  }, [resolved])
  // Effective id, also while the library is pending (cached layers).
  useEffect(() => {
    void loadThemeFonts(resolved.id)
  }, [resolved.id])
  // Font tokens naming another theme's bundled family (e.g. set in the Appearance panel).
  const { sans, display, mono } = resolved.tokens
  useEffect(() => {
    familyThemes(`${sans} ${display} ${mono}`).forEach((id) => void loadThemeFonts(id))
  }, [sans, display, mono])
  useEffect(() => {
    // ?demo=1 shows the sample: it must not become this device's cached theme.
    if (!pending && live !== undefined && !demo) writeThemeCache({ settings: lib, device: live })
  }, [pending, lib, live, demo])
  return resolved
}
