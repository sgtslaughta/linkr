import type { Id } from '../model/types'
import { DuplicatesDialog } from './DuplicatesDialog'
import { ExportDialog } from './ExportDialog'
import { ImportDialog } from './ImportDialog'

export type LibraryDialog = 'import' | 'export' | 'duplicates' | null

/** The dialogs behind the Library menu; at most one is open. */
export function LibraryDialogs({ open, onClose, groupId }: { open: LibraryDialog; onClose(): void; groupId?: Id }) {
  return (
    <>
      <ImportDialog open={open === 'import'} onClose={onClose} />
      <ExportDialog open={open === 'export'} onClose={onClose} groupId={groupId} />
      <DuplicatesDialog open={open === 'duplicates'} onClose={onClose} />
    </>
  )
}
