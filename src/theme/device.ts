import { del, get, set } from 'idb-keyval'
import type { ThemeSettings } from './types'

const KEY = 'device:theme'
/** Fired on window after setDeviceTheme, so the theme controller re-resolves. */
export const DEVICE_THEME_EVENT = 'linkr:device-theme'

/** This device's override (not synced). Unvalidated: resolveTheme sanitizes it. */
export async function getDeviceTheme(): Promise<ThemeSettings | null> {
  try {
    return (await get<ThemeSettings>(KEY)) ?? null
  } catch {
    return null
  }
}

export async function setDeviceTheme(t: ThemeSettings | null): Promise<void> {
  await (t ? set(KEY, t) : del(KEY))
  window.dispatchEvent(new Event(DEVICE_THEME_EVENT))
}
