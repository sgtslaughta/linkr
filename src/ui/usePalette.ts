import { useState } from 'react'
import { navigate } from '../app/route'
import { useLibrary } from '../store/library'
import { useShortcuts } from '../keys/useShortcuts'
import { saveFromGesture } from './useShellKeys'
import { buildCommands, type Command } from './commands'
import { useImportBlocked, READ_ONLY_NEWER } from './readOnly'
import type { LibraryDialog } from './LibraryDialogs'

interface Actions {
  newLink(): void
  newGroup(): void
  trash(): void
  toggleYaml(): void
  dialog(d: LibraryDialog): void
  help(): void
}

/** Palette open state, its ⌘K shortcut and the command list, for the Shell. */
export function usePalette(a: Actions): { open: boolean; commands: Command[]; onClose(): void } {
  const [open, setOpen] = useState(false)
  const readOnly = useLibrary((s) => s.readOnly)
  const newer = useLibrary((s) => s.collection.version > 1)
  const noGroups = useLibrary((s) => s.collection.groups.length === 0)
  const shortcuts = useLibrary((s) => s.collection.settings.shortcuts)
  const importBlocked = useImportBlocked()
  useShortcuts({ palette: () => setOpen(true) })
  const { undo, redo } = useLibrary.getState()
  const commands = buildCommands(
    {
      newLink: a.newLink,
      newGroup: a.newGroup,
      importFile: () => a.dialog('import'),
      exportFile: () => a.dialog('export'),
      duplicates: () => a.dialog('duplicates'),
      trash: a.trash,
      toggleYaml: a.toggleYaml,
      help: a.help,
      setup: () => navigate('#/setup'),
      undo,
      redo,
      save: saveFromGesture,
    },
    {
      readOnly: readOnly ? (newer ? READ_ONLY_NEWER : 'Read-only library: editing is off.') : null,
      importBlocked,
      noGroups,
      shortcuts,
    },
  )
  return { open, commands, onClose: () => setOpen(false) }
}
