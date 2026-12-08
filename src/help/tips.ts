import { formatCombo, isMac, resolveShortcuts, type Action } from '../keys/keymap'
import { useLibrary } from '../store/library'
import { viewTip } from '../views/registry'

/** action = keyboard-map action id; help = HELP_TOPICS id. */
export interface Tip {
  label: string
  action?: Action
  help?: string
}

/**
 * Every control's tooltip copy, by id. Sentence case, ≤ 60 chars, no trailing period, verb first for actions.
 * Terms: Library, Group, Link, Source, Theme. Dynamic labels (counts, names) are passed to <Tip label> instead.
 */
export const TIPS: Record<string, Tip> = {
  // Top bar
  search: { label: 'Search links, groups and commands', action: 'palette', help: 'search-operators' },
  openAll: { label: 'Open every link in this group in tabs', action: 'openGroup' },
  addLink: { label: 'Add a link to this group' },
  addMore: { label: 'More ways to add: group, import, bookmarklet' },
  addGroup: { label: 'Add a top-level group' },
  autoGroup: { label: 'Sort links into subgroups by domain or type' },
  'view.cards': { label: viewTip('cards') },
  'view.table': { label: viewTip('table') },
  'view.start': { label: viewTip('start') },
  'view.miller': { label: viewTip('miller') },
  density: { label: 'Row density' },
  'density.compact': { label: 'Compact density: small cards, 28px rows' },
  'density.comfortable': { label: 'Comfortable density: medium cards, 32px rows' },
  'density.spacious': { label: 'Spacious density: large cards, 44px rows' },
  yaml: { label: 'Edit this library as YAML' },
  sources: { label: 'Choose where your library is saved' },
  status: { label: 'Save status — select for details' },
  appearance: { label: 'Change theme, colors and layout' },
  help: { label: 'Help and keyboard shortcuts', action: 'help' },
  undo: { label: 'Undo', action: 'undo' },
  redo: { label: 'Redo', action: 'redo' },
  more: { label: 'More tools' },
  library: { label: 'Library actions: import, export, trash' },
  settings: { label: 'Settings', action: 'settings' },
  // Links and groups
  open: { label: 'Open this link in a new tab', action: 'open' },
  copyUrl: { label: 'Copy link address' },
  edit: { label: 'Edit this link', action: 'edit' },
  moveTo: { label: 'Move to another group' },
  delete: { label: 'Move to Trash (kept for 30 days)', action: 'trash' },
  navToggle: { label: 'Show or hide groups' },
  reset: { label: 'Reset to theme default' },
}

export interface TipProps {
  label: string
  shortcut?: string
}

/** Tooltip props for a registry id; the shortcut follows the current keyboard map and platform. */
export function tipFor(id: string, shortcuts?: Record<string, string>, mac = isMac()): TipProps {
  const t = TIPS[id]
  if (!t) throw new Error(`No tooltip registered for "${id}"`)
  if (!t.action) return { label: t.label }
  const map = resolveShortcuts(shortcuts ?? useLibrary.getState().collection.settings.shortcuts ?? {})
  const combos = map[t.action].trim().split(/\s+/)
  return { label: t.label, shortcut: combos.map((c) => formatCombo(c, mac)).join(' / ') }
}

/** The platform's command modifier as written in tooltips: "⌘" or "Ctrl". */
export const modName = (mac = isMac()) => formatCombo('mod+x', mac).slice(0, -1).replace(/\+$/, '')

/** A key combo as the keymap writes it, e.g. comboText('mod+a') = "⌘A" or "Ctrl+A". */
export const comboText = (combo: string, mac = isMac()) => formatCombo(combo, mac)
