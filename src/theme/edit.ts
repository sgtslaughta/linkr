import { useLibrary } from '../store/library'
import { getDeviceTheme, setDeviceTheme } from './device'
import type { ThemeSettings } from './types'

type Map = Record<string, unknown>

/** Set (or, with undefined, delete) `path` like 'layout.density' in a theme map, creating maps on the way. */
function setPath(theme: Map, path: string, value: unknown): void {
  const keys = path.split('.')
  const last = keys.pop()!
  let o = theme
  for (const k of keys) {
    if (typeof o[k] !== 'object' || o[k] === null) {
      if (value === undefined) return // nothing to delete
      o[k] = {}
    }
    o = o[k] as Map
  }
  if (value === undefined) delete o[last]
  else o[last] = value
}

/** One theme field: synced → one store.edit on settings.theme (one undo step); device → this device's override. */
export function setThemeField(path: string, value: unknown, scope: 'synced' | 'device'): void {
  if (scope === 'synced') {
    useLibrary.getState().edit((d) => setPath(d.settings.theme as Map, path, value))
    return
  }
  void getDeviceTheme().then((t) => {
    const next = structuredClone(t ?? {}) as Map
    setPath(next, path, value)
    return setDeviceTheme(next as ThemeSettings)
  })
}
