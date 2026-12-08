import { formatCombo, isMac, resolveShortcuts, type Action } from '../keys/keymap'
import { SECTIONS, type SectionId } from './settings/sections'

export interface Command {
  id: string
  label: string
  /** Tooltip: what it does, or why it is disabled. */
  title: string
  /** Display form, e.g. "Ctrl+Z" or "⌘Z". */
  shortcut?: string
  run(): void
  disabled?: boolean
  /** Other words that find it: "new" finds Add link and Add group. */
  also?: string
}

/**
 * Interface deviation from the Task 8 brief: every action is optional (a command with no handler is
 * hidden, so help/setup stay out until their tasks wire them), and buildCommands takes a second
 * `Options` argument for disabled reasons and shortcut overrides.
 */
export interface CommandActions {
  newLink?(): void
  newGroup?(): void
  importFile?(): void
  exportFile?(): void
  duplicates?(): void
  trash?(): void
  toggleYaml?(): void
  help?(): void
  tour?(): void
  shortcuts?(): void
  setup?(): void
  settings?(): void
  undo?(): void
  redo?(): void
  save?(): void
}

interface Options {
  /** Why editing is off, or null/undefined when the library can be edited. */
  readOnly?: string | null
  /** Why importing is off (may differ from readOnly). */
  importBlocked?: string | null
  /** No groups yet: Add link still works, and its form makes Inbox. */
  noGroups?: boolean
  /** `settings.shortcuts` overrides. */
  shortcuts?: Record<string, string>
}

const NO_GROUP_TITLE = 'Add a link; with no groups yet, it goes in a new Inbox group'

type Spec = [id: keyof CommandActions, label: string, title: string, edits?: boolean, key?: Action, also?: string]

const SPECS: Spec[] = [
  ['newLink', 'Add link', 'Add a link to the open group', true, undefined, 'new'],
  ['newGroup', 'Add group', 'Add a top-level group', true, undefined, 'new'],
  ['importFile', 'Import bookmarks…', 'Bring in links from a browser export, YAML or JSON file', true],
  ['exportFile', 'Export…', 'Save a copy of the library as YAML, JSON or browser bookmarks'],
  ['duplicates', 'Find duplicates…', 'List links that point to the same address'],
  ['trash', 'Open Trash', 'Show trashed links and groups; kept 30 days'],
  ['toggleYaml', 'Toggle YAML editor', 'Show or hide the library as editable YAML'],
  ['help', 'Help', 'Search the help topics', false, 'help'],
  ['tour', 'Take the tour', 'A short walk through the main controls'],
  ['shortcuts', 'Keyboard shortcuts', 'See and change every shortcut'],
  ['settings', 'Settings…', 'Change autosave, appearance, storage, shortcuts, tags, types and this device\'s options', false, 'settings'],
  ['setup', 'Capture and go-links', 'Set up the bookmarklet and address-bar go-links'],
  ['undo', 'Undo', 'Undo the last change', true, 'undo'],
  ['redo', 'Redo', 'Redo the last undone change', true, 'redo'],
  ['save', 'Save now', 'Write the library to its file now, or allow file access first', true, 'save'],
]

/** The palette's command list, in display order. */
export function buildCommands(a: CommandActions, o: Options = {}): Command[] {
  const keys = resolveShortcuts(o.shortcuts ?? {})
  const mac = isMac()
  return SPECS.flatMap(([id, label, title, edits, key, also]) => {
    const run = a[id]
    if (!run) return []
    // Add link stays on with no groups, as the top-bar + Link: its form picks a group, or saves to Inbox (P2-055)
    const why = (id === 'importFile' ? o.importBlocked : edits && o.readOnly) || ''
    const tip = id === 'newLink' && o.noGroups ? NO_GROUP_TITLE : title
    return [{ id, label, title: why || tip, shortcut: key && formatCombo(keys[key], mac), run, disabled: !!why, also }]
  })
}

/** "Settings: Appearance" and the rest: each opens Settings on its section. */
export const settingsCommands = (open: (s: SectionId) => void): Command[] =>
  SECTIONS.map((s) => ({ id: `settings-${s.id}`, label: `Settings: ${s.label}`, title: s.tip, run: () => open(s.id) }))
