export type Action =
  | 'palette' | 'search' | 'next' | 'prev' | 'open' | 'openGroup' | 'edit' | 'trash' | 'help' | 'undo' | 'redo' | 'save' | 'settings'

export const ACTIONS: Action[] = [
  'palette', 'search', 'next', 'prev', 'open', 'openGroup', 'edit', 'trash', 'help', 'undo', 'redo', 'save', 'settings',
]

export const DEFAULT_SHORTCUTS: Record<Action, string> = {
  palette: 'mod+k',
  search: '/',
  next: 'j',
  prev: 'k',
  open: 'enter',
  openGroup: 'o',
  edit: 'e',
  trash: 'delete backspace',
  help: '?',
  undo: 'mod+z',
  redo: 'mod+shift+z ctrl+y',
  save: 'mod+s',
  settings: 'mod+,',
}

export const ACTION_LABELS: Record<Action, string> = {
  palette: 'Command palette',
  search: 'Focus search',
  next: 'Next link',
  prev: 'Previous link',
  open: 'Open link',
  openGroup: 'Open all in tabs',
  edit: 'Edit link or group',
  trash: 'Move to Trash',
  help: 'Keyboard shortcuts',
  undo: 'Undo',
  redo: 'Redo',
  save: 'Save now',
  settings: 'Settings',
}

export type KeyLike = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>

export const isMac = (): boolean => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

export function resolveShortcuts(user: Record<string, string>): Record<Action, string> {
  const out = { ...DEFAULT_SHORTCUTS }
  for (const a of ACTIONS) if (typeof user[a] === 'string' && user[a].trim()) out[a] = user[a]
  return out
}

const alts = (combo: string) => combo.trim().toLowerCase().split(/\s+/).filter(Boolean)
const keyName = (k: string) => (k === ' ' ? 'space' : k === '+' ? 'plus' : k.toLowerCase())
// Single printable non-letter keys (?, /) are produced with Shift on some layouts, so Shift is not compared.
const shiftFree = (key: string) => key === 'plus' || (key.length === 1 && !/[a-z]/.test(key))

export function matchesCombo(e: KeyLike, combo: string, mac: boolean): boolean {
  const key = keyName(e.key)
  return alts(combo).some((alt) => {
    const parts = alt.split('+')
    const want = parts.pop()
    if (want !== key) return false
    const m = new Set(parts)
    const mod = m.has('mod')
    if (e.metaKey !== (m.has('meta') || (mod && mac))) return false
    if (e.ctrlKey !== (m.has('ctrl') || (mod && !mac))) return false
    if (e.altKey !== m.has('alt')) return false
    return (shiftFree(want) && !m.has('shift')) || e.shiftKey === m.has('shift')
  })
}

const MODIFIER_KEYS = ['shift', 'control', 'alt', 'meta', 'altgraph', 'os', 'dead', 'process', 'unidentified']

export function comboFromEvent(e: KeyLike, mac: boolean): string | null {
  const key = keyName(e.key)
  if (MODIFIER_KEYS.includes(key)) return null
  const parts: string[] = []
  const mod = mac ? e.metaKey : e.ctrlKey
  if (mod) parts.push('mod')
  if (e.ctrlKey && mac) parts.push('ctrl')
  if (e.altKey) parts.push('alt')
  if (e.shiftKey && !shiftFree(key)) parts.push('shift')
  if (e.metaKey && !mac) parts.push('meta')
  return [...parts, key].join('+')
}

const KEY_LABELS: Record<string, string> = {
  enter: 'Enter', delete: 'Delete', backspace: 'Backspace', plus: '+', escape: 'Esc', space: 'Space',
  arrowdown: 'Down', arrowup: 'Up', arrowleft: 'Left', arrowright: 'Right',
}

export function formatCombo(combo: string, mac: boolean): string {
  const parts = (alts(combo)[0] ?? '').split('+')
  const key = parts.pop() ?? ''
  const m = new Set(parts)
  const label = KEY_LABELS[key] ?? key.toUpperCase()
  if (mac) {
    const k = key === 'backspace' ? '⌫' : key === 'delete' ? '⌦' : label
    const cmd = m.has('mod') || m.has('meta')
    return `${m.has('ctrl') ? '⌃' : ''}${m.has('alt') ? '⌥' : ''}${m.has('shift') ? '⇧' : ''}${cmd ? '⌘' : ''}${k}`
  }
  const names = [
    (m.has('mod') || m.has('ctrl')) && 'Ctrl', m.has('alt') && 'Alt', m.has('shift') && 'Shift', m.has('meta') && 'Meta',
  ].filter(Boolean)
  return [...names, label].join('+')
}

// Canonical form so modifier order and mod/ctrl/meta aliases compare equal.
function normalize(alt: string, mac: boolean): string {
  const parts = alt.split('+')
  const key = parts.pop()
  const m = new Set(parts.map((p) => (p === (mac ? 'meta' : 'ctrl') ? 'mod' : p)))
  return [...['mod', 'ctrl', 'alt', 'shift', 'meta'].filter((x) => m.has(x)), key].join('+')
}

export function findConflicts(map: Record<Action, string>, mac = isMac()): [Action, Action][] {
  const out: [Action, Action][] = []
  const norm = (a: Action) => alts(map[a]).map((c) => normalize(c, mac))
  ACTIONS.forEach((a, i) => {
    const mine = norm(a)
    for (const b of ACTIONS.slice(i + 1)) if (norm(b).some((c) => mine.includes(c))) out.push([a, b])
  })
  return out
}

// Combos most browsers handle before the page sees them (or at all).
const BROWSER_RESERVED = [
  'mod+t', 'mod+w', 'mod+n', 'mod+l', 'mod+r', 'mod+q', 'mod+tab', 'mod+shift+t', 'mod+shift+n', 'mod+shift+w',
  'ctrl+tab', 'ctrl+shift+tab', 'mod+f', 'mod+p', 'mod+d', 'mod+h', 'mod+j', 'mod+plus', 'mod+-', 'mod+0', 'f5', 'f11', 'f12',
]

/** True when the browser may act on this combo before the app sees it. */
export function browserReserved(combo: string, mac: boolean): boolean {
  const mine = alts(combo).map((c) => normalize(c, mac))
  return BROWSER_RESERVED.some((r) => mine.includes(normalize(r, mac)))
}

/** Has Ctrl, ⌘ or Alt, or is a function key: safe to fire while typing (a bare letter would be untypable). */
export function isCommandCombo(combo: string): boolean {
  return alts(combo).every((c) => /(^|\+)(mod|ctrl|meta|alt)\+/.test(c) || /^f\d{1,2}$/.test(c.split('+').pop() ?? ''))
}

/** Actions that also fire inside text fields, so they need a command combo. */
export const IN_FIELD: Action[] = ['palette', 'save', 'settings']
