import { useLibrary } from '../store/library'
import { getDeviceTheme, setDeviceTheme } from './device'
import type { ThemeSettings } from './types'

type Map = Record<string, unknown>

const KEY = /^[A-Za-z][\w-]*$/
const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor'])

/** 'layout.density' -> ['layout', 'density']; null for anything that could reach a prototype. */
function keysOf(path: string): string[] | null {
  const keys = path.split('.')
  return keys.every((k) => KEY.test(k) && !FORBIDDEN.has(k)) ? keys : null
}

/** Set (or, with undefined, delete) `keys` in a theme map, creating own maps on the way. */
function setPath(theme: Map, keys: string[], value: unknown): void {
  const last = keys[keys.length - 1]
  let o = theme
  for (const k of keys.slice(0, -1)) {
    const next = Object.hasOwn(o, k) ? o[k] : undefined
    if (typeof next !== 'object' || next === null || Array.isArray(next)) {
      if (value === undefined) return // nothing to delete
      o[k] = {}
    }
    o = o[k] as Map
  }
  if (value === undefined) delete o[last]
  else o[last] = value
}

/**
 * Theme fields, together: synced → one store.edit on settings.theme (one undo step); device → this device's
 * override. Paths are dot-separated plain keys; anything else (e.g. `__proto__`) is ignored. Resolves when stored.
 */
export async function setThemeFields(entries: [path: string, value: unknown][], scope: 'synced' | 'device'): Promise<void> {
  const ops = entries.flatMap(([p, v]) => {
    const keys = keysOf(p)
    return keys ? [{ keys, v }] : []
  })
  if (!ops.length) return
  if (scope === 'synced') {
    useLibrary.getState().edit((d) => ops.forEach(({ keys, v }) => setPath(d.settings.theme as Map, keys, v)))
    return
  }
  try {
    const next = structuredClone((await getDeviceTheme()) ?? {}) as Map
    ops.forEach(({ keys, v }) => setPath(next, keys, v))
    await setDeviceTheme(next as ThemeSettings)
  } catch {
    console.warn('Could not save the theme on this device') // no path or value: they may be user data
  }
}

/** One theme field (see setThemeFields). */
export const setThemeField = (path: string, value: unknown, scope: 'synced' | 'device'): Promise<void> => setThemeFields([[path, value]], scope)
