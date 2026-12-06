import { Library } from 'lucide-react'
import { useLibrary } from '../store/library'
import { MenuButton } from './kit/Menu'

const NEWER = 'This file was made by a newer Linkr. Read-only.'
const LOCKED = 'Read-only library. Import into one you can edit: Get started or Sources.'

/** Why importing is off, or null when the library can be edited. */
export function useImportBlocked(): string | null {
  const readOnly = useLibrary((s) => s.readOnly)
  const newer = useLibrary((s) => s.collection.version > 1)
  return readOnly ? (newer ? NEWER : LOCKED) : null
}

export interface LibraryMenuProps {
  onImport(): void
  onExport(): void
  onDuplicates(): void
  onTrash(): void
}

/** Top-bar menu for whole-library chores: import, export, duplicates, trash. */
export function LibraryMenu({ onImport, onExport, onDuplicates, onTrash }: LibraryMenuProps) {
  const blocked = useImportBlocked()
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
        { label: 'Trash', title: 'Deleted links and groups, kept for 30 days', onSelect: onTrash },
      ]}
    />
  )
}
