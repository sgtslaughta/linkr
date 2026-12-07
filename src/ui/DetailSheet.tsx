import { useEffect, type ComponentProps } from 'react'
import { closeDetails, useDetailSheet, usePaneHidden } from './sheetState'
import { DetailPanel } from './DetailPanel'
import { Dialog } from './kit/Dialog'

type Props = ComponentProps<typeof DetailPanel>

/**
 * The detail pane as a modal sheet where the pane is hidden (under 1100px): a side sheet from 768px, full
 * height below. Same content and actions; Close, Esc and focus return come from the kit Dialog. An action
 * that opens its own dialog (Edit, Move to, Trash) closes the sheet first. It closes by itself when the
 * link goes away or the window grows wide enough for the pane.
 */
export function DetailSheet(p: Props) {
  const open = useDetailSheet((s) => s.open)
  const hidden = usePaneHidden()
  const shown = open && hidden && !!p.link
  useEffect(() => {
    if (open && !shown) closeDetails()
  }, [open, shown])
  const then = (fn: () => void) => () => {
    closeDetails()
    fn()
  }
  return (
    <Dialog open={shown} title="Link details" className="detail-sheet" onClose={closeDetails}>
      <DetailPanel {...p} onEditLink={then(p.onEditLink)} onMoveLink={then(p.onMoveLink)} onTrashLink={then(p.onTrashLink)} />
    </Dialog>
  )
}
