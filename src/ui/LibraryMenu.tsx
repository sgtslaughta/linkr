import { TIPS } from '../help/tips'
import { Library } from 'lucide-react'
import { navigate } from '../app/route'
import { MenuButton } from './kit/Menu'
import { useImportBlocked } from './readOnly'
import { useUi } from '../store/ui'
import { openFillMissing } from './FillMissingDialog'
import { readOnlyWhy } from './useExternalDrop'
import { useLibrary } from '../store/library'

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
  const readOnly = useLibrary((s) => s.readOnly)
  return (
    <MenuButton
      label="Library"
      lead={<Library size={16} strokeWidth={1.5} aria-hidden />}
      title={TIPS.library.label}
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
        { label: 'Settings…', title: 'Autosave, icons, link types, tag colors and options for this device', onSelect: () => useUi.getState().openDialog('settings') },
        { label: 'Help', title: 'Search the help topics', onSelect: () => useUi.getState().openHelp() },
        ...(onHelp ? [{ label: 'Keyboard shortcuts…', title: 'See and change every shortcut', onSelect: onHelp }] : []),
      ]}
    />
  )
}
