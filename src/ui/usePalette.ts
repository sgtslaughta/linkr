import { useState } from 'react'
import { create } from 'zustand'
import { navigate } from '../app/route'
import { FORMAT_VERSION } from '../model/types'
import { BLOCKED, useBlocked, useLibrary } from '../store/library'
import { useShortcuts } from '../keys/useShortcuts'
import { saveFromGesture } from './useShellKeys'
import { buildCommands, type Command } from './commands'
import { useImportBlocked, READ_ONLY_NEWER } from './readOnly'
import type { DialogId } from '../store/ui'

interface Actions {
  newLink(): void
  newGroup(): void
  trash(): void
  toggleYaml(): void
  dialog(d: DialogId): void
  help(): void
  tour(): void
  keys(): void
}

/** Requests to open the palette from outside the Shell, numbered so each opens it once. */
const useRequest = create<{ n: number; query: string }>(() => ({ n: 0, query: '' }))

/** Open the mounted Shell's palette with text already typed (an unmatched go-link). */
export const openPalette = (query: string) => useRequest.setState((s) => ({ n: s.n + 1, query }))

/** Palette open state, its ⌘K shortcut and the command list, for the Shell. */
export function usePalette(a: Actions): { open: boolean; initialQuery: string; commands: Command[]; onClose(): void } {
  const [{ open, query }, setState] = useState({ open: false, query: '' })
  const request = useRequest()
  // Requests made before this Shell mounted are not ours.
  const [taken, setTaken] = useState(request.n)
  if (request.n !== taken) {
    setTaken(request.n)
    setState({ open: true, query: request.query })
  }
  const blocked = useBlocked()
  const readOnly = useLibrary((s) => s.readOnly)
  const newer = useLibrary((s) => s.collection.version > FORMAT_VERSION)
  const noGroups = useLibrary((s) => s.collection.groups.length === 0)
  const shortcuts = useLibrary((s) => s.collection.settings.shortcuts)
  const importBlocked = useImportBlocked()
  useShortcuts({ palette: () => setState({ open: true, query: '' }) })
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
      tour: a.tour,
      shortcuts: a.keys,
      setup: () => navigate('#/setup'),
      settings: () => a.dialog('settings'),
      undo,
      redo,
      save: saveFromGesture,
    },
    {
      readOnly: blocked ? `${BLOCKED}.` : readOnly ? (newer ? READ_ONLY_NEWER : 'Read-only library: editing is off.') : null,
      importBlocked,
      noGroups,
      shortcuts,
    },
  )
  return { open, initialQuery: query, commands, onClose: () => setState({ open: false, query: '' }) }
}
