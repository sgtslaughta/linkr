import type { Id } from '../model/types'
import { useUi } from '../store/ui'
import { DuplicatesDialog } from './DuplicatesDialog'
import { ExportDialog } from './ExportDialog'
import { ImportDialog } from './ImportDialog'
import { AutoGroupDialog } from './AutoGroupDialog'
import { FillMissingDialog } from './FillMissingDialog'
import { SettingsPanel } from './settings/SettingsPanel'

/** The dialogs behind the Library menu and palette; at most one is open (useUi.dialog). */
export function LibraryDialogs({ groupId }: { groupId?: Id }) {
  const open = useUi((s) => s.dialog?.id)
  const onClose = useUi((s) => s.closeDialog)
  return (
    <>
      <ImportDialog open={open === 'import'} onClose={onClose} />
      <ExportDialog open={open === 'export'} onClose={onClose} groupId={groupId} />
      <DuplicatesDialog open={open === 'duplicates'} onClose={onClose} />
      <AutoGroupDialog open={open === 'autogroup'} onClose={onClose} groupId={groupId} />
      <FillMissingDialog />
      <SettingsPanel />
    </>
  )
}
