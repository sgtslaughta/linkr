import { useReducer } from 'react'
import { Library } from 'lucide-react'
import { navigate } from '../app/route'
import { MenuButton } from './kit/Menu'
import { useImportBlocked } from './readOnly'
import { useUi } from '../store/ui'
import { openFillMissing } from './FillMissingDialog'
import { readOnlyWhy } from './useExternalDrop'
import { useLibrary } from '../store/library'
import { askBeforeOpen, setAskBeforeOpen } from './openTabs'

export interface LibraryMenuProps {
  onImport(): void
  onExport(): void
  onDuplicates(): void
  onTrash(): void
  /** Keyboard shortcuts: a mouse route back in if a rebinding locks the keyboard out. */
  onHelp?(): void
}

/** Top-bar menu for whole-library chores: import, export, duplicates, trash, capture setup. */
export function LibraryMenu({ onImport, onExport, onDuplicates, onTrash, onHelp }: LibraryMenuProps) {
  const blocked = useImportBlocked()
  // device pref in localStorage: read on every render, re-render after a toggle
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  const ask = askBeforeOpen()
  const readOnly = useLibrary((s) => s.readOnly)
  return (
    <MenuButton
      label="Library"
      lead={<Library size={16} strokeWidth={1.5} aria-hidden />}
      title="Import, export, find duplicates or open the Trash"
      items={[
        {
          label: 'Import bookmarks…',
          title: blocked ?? 'Bring in a browser bookmarks HTML file, or a Linkr YAML or JSON file',
          onSelect: onImport,
          disabled: !!blocked,
        },
        { label: 'Export…', title: 'Download the library as browser bookmarks, YAML or JSON', onSelect: onExport },
        { label: 'Find duplicates…', title: 'Find links saved more than once and merge them', onSelect: onDuplicates },
        {
          label: 'Fill in missing titles & descriptions…',
          title: readOnly ? readOnlyWhy() : 'Look up the title and description of links that lack them',
          onSelect: () => openFillMissing(),
          disabled: readOnly,
        },
        { label: 'Trash', title: 'Deleted links and groups, kept for 30 days', onSelect: onTrash },
        { label: 'Capture and go-links…', title: 'Set up the bookmarklet and address-bar go-links', onSelect: () => navigate('#/setup') },
        {
          label: 'Ask before opening many tabs',
          title: ask ? 'On: Open all asks first on this device. Choose to stop asking' : "Off on this device (Don't ask again). Choose to ask again",
          checked: ask,
          onSelect: () => {
            setAskBeforeOpen(!ask)
            rerender()
          },
        },
        { label: 'Settings…', title: 'Autosave, icons, link types, tag colors and options for this device', onSelect: () => useUi.getState().openDialog('settings') },
        { label: 'Help', title: 'How Linkr works and every help topic', onSelect: () => navigate('#/help') },
        ...(onHelp ? [{ label: 'Keyboard shortcuts…', title: 'See and change every shortcut', onSelect: onHelp }] : []),
      ]}
    />
  )
}
