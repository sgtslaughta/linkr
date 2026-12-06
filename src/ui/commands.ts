import { formatCombo, isMac, resolveShortcuts, type Action } from '../keys/keymap'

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

export interface CommandActions {
  newLink(): void
  newGroup(): void
  /** Optional until their dialogs land; a missing action shows the command disabled. */
  importFile?(): void
  exportFile?(): void
  duplicates(): void
  trash(): void
  toggleYaml(): void
  help?(): void
  setup?(): void
  undo(): void
  redo(): void
}

interface Options {
  readOnly?: boolean
  /** `settings.shortcuts` overrides. */
  shortcuts?: Record<string, string>
}

const READ_ONLY = 'Read-only: this file was made by a newer Linkr'
const LATER = 'Not available in this version yet'
const noop = () => {}

type Spec = [id: keyof CommandActions, label: string, title: string, edits?: boolean, key?: Action]

const SPECS: Spec[] = [
  ['newLink', 'New link', 'Add a link to the open group', true],
  ['newGroup', 'New group', 'Add a top-level group', true],
  ['importFile', 'Import bookmarks…', 'Bring in links from a browser export, YAML or JSON file', true],
  ['exportFile', 'Export…', 'Save a copy of the library as YAML, JSON or browser bookmarks'],
  ['duplicates', 'Find duplicates…', 'List links that point to the same address'],
  ['trash', 'Open Trash', 'Show trashed links and groups; kept 30 days'],
  ['toggleYaml', 'Toggle YAML editor', 'Show or hide the library as editable YAML'],
  ['help', 'Keyboard shortcuts', 'List every shortcut', false, 'help'],
  ['setup', 'Capture and go-links', 'Set up the bookmarklet and address-bar go-links'],
  ['undo', 'Undo', 'Undo the last change', true, 'undo'],
  ['redo', 'Redo', 'Redo the last undone change', true, 'redo'],
]

/** The palette's command list, in display order. */
export function buildCommands(a: CommandActions, o: Options = {}): Command[] {
  const keys = resolveShortcuts(o.shortcuts ?? {})
  const mac = isMac()
  return SPECS.map(([id, label, title, edits, key]) => {
    const run = a[id]
    const why = !run ? LATER : edits && o.readOnly ? READ_ONLY : ''
    return {
      id,
      label,
      title: why || title,
      shortcut: key && formatCombo(keys[key], mac),
      run: run ?? noop,
      disabled: !!why,
    }
  })
}
