import { useMemo } from 'react'
import { MoveToMenu } from '../MoveToMenu'
import { useBulkDialog } from './bulk'
import { useSelection } from './store'
import { TagsDialog } from './TagsDialog'

const close = () => useBulkDialog.setState({ open: null })

/** The dialog the bulk actions opened, over the current selection. */
export function BulkDialogs() {
  const open = useBulkDialog((s) => s.open)
  const sel = useSelection((s) => s.ids)
  const ids = useMemo(() => [...sel], [sel])
  if (!open || !ids.length) return null
  if (open === 'tags') return <TagsDialog ids={ids} onClose={close} />
  return <MoveToMenu itemId={ids[0]} itemIds={ids} onClose={close} />
}
