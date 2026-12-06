import { findGroup } from '../model/tree'
import type { Id } from '../model/types'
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

/** Group override paths: the panel's token paths map to `accent`; per-mode clears are dropped (one accent). */
const groupPath = (p: string): string | null => (/^(light|dark)\./.test(p) ? null : p.replace(/^tokens\.accent$/, 'accent'))

/** Fields of group.theme, together: one store.edit (one undo step). An emptied override is removed. */
export function setGroupThemeFields(groupId: Id, entries: [path: string, value: unknown][]): void {
  const ops = entries.flatMap(([p, v]) => {
    const gp = groupPath(p)
    const keys = gp === null ? null : keysOf(gp)
    return keys ? [{ keys, v }] : []
  })
  if (!ops.length) return
  useLibrary.getState().edit((d) => {
    const g = findGroup(d, groupId)
    if (!g) return
    const theme = (typeof g.theme === 'object' && g.theme !== null && !Array.isArray(g.theme) ? g.theme : {}) as Map
    ops.forEach(({ keys, v }) => setPath(theme, keys, v))
    // A Reset of the last nested field leaves no empty map behind (e.g. `layout: {}`).
    for (const [k, v] of Object.entries(theme)) if (typeof v === 'object' && v !== null && !Array.isArray(v) && !Object.keys(v).length) delete theme[k]
    if (Object.keys(theme).length) g.theme = theme
    else delete g.theme
  })
}

/** "Reset group appearance": delete group.theme (one undo step). */
export function resetGroupTheme(groupId: Id): void {
  useLibrary.getState().edit((d) => {
    const g = findGroup(d, groupId)
    if (g) delete g.theme
  })
}
