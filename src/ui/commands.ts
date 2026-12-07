import { formatCombo, isMac, resolveShortcuts, type Action } from '../keys/keymap'
import { NEED_GROUP } from './readOnly'

export interface Command {
  id: string
  label: string
  /** Tooltip: what it does, or why it is disabled. */
  title: string
  /** Display form, e.g. "Ctrl+Z" or "⌘Z". */
  shortcut?: string
  run(): void
  disabled?: boolean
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
  /** No groups yet: a link needs one. */
  noGroups?: boolean
  /** `settings.shortcuts` overrides. */
  shortcuts?: Record<string, string>
}

const NO_GROUP = NEED_GROUP

type Spec = [id: keyof CommandActions, label: string, title: string, edits?: boolean, key?: Action]

const SPECS: Spec[] = [
  ['newLink', 'New link', 'Add a link to the open group', true],
  ['newGroup', 'New group', 'Add a top-level group', true],
  ['importFile', 'Import bookmarks…', 'Bring in links from a browser export, YAML or JSON file', true],
  ['exportFile', 'Export…', 'Save a copy of the library as YAML, JSON or browser bookmarks'],
  ['duplicates', 'Find duplicates…', 'List links that point to the same address'],
  ['trash', 'Open Trash', 'Show trashed links and groups; kept 30 days'],
  ['toggleYaml', 'Toggle YAML editor', 'Show or hide the library as editable YAML'],
  ['help', 'Help', 'Search the help topics', false, 'help'],
  ['tour', 'Take the tour', 'A short walk through the main controls'],
  ['shortcuts', 'Keyboard shortcuts', 'See and change every shortcut'],
  ['settings', 'Settings…', 'Change autosave, icons, link types, tag colors and this device\'s options'],
  ['setup', 'Capture and go-links', 'Set up the bookmarklet and address-bar go-links'],
  ['undo', 'Undo', 'Undo the last change', true, 'undo'],
  ['redo', 'Redo', 'Redo the last undone change', true, 'redo'],
  ['save', 'Save now', 'Write the library to its file now, or allow file access first', true, 'save'],
]

/** The palette's command list, in display order. */
export function buildCommands(a: CommandActions, o: Options = {}): Command[] {
  const keys = resolveShortcuts(o.shortcuts ?? {})
  const mac = isMac()
  return SPECS.flatMap(([id, label, title, edits, key]) => {
    const run = a[id]
    if (!run) return []
    const why =
      (id === 'importFile' ? o.importBlocked : edits && o.readOnly) || (id === 'newLink' && o.noGroups && NO_GROUP) || ''
    return [{ id, label, title: why || title, shortcut: key && formatCombo(keys[key], mac), run, disabled: !!why }]
  })
}
