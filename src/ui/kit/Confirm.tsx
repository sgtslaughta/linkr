import { Dialog } from './Dialog'
import { Tooltip } from '../tooltip/Tooltip'

interface ConfirmProps {
  title: string
  /** The question, e.g. "Delete “X” forever? This can't be undone." */
  message: string
  confirm: string
  /** Tooltip for the confirm button: what happens. */
  confirmTitle: string
  /** Permanent deletes get the destructive style. */
  danger?: boolean
  onConfirm(): void
  onClose(): void
}

/** Yes/no question on the kit Dialog. Cancel is focused first, so Enter never destroys by accident. */
export function Confirm({ title, message, confirm, confirmTitle, danger, onConfirm, onClose }: ConfirmProps) {
  return (
    <Dialog
      open
      title={title}
      onClose={onClose}
      footer={
        <>
          <Tooltip label="Keep everything as it is (Esc)">
            <button type="button" className="btn" onClick={onClose} autoFocus>
              Cancel
            </button>
          </Tooltip>
          <Tooltip label={confirmTitle}>
            <button
              type="button"
              className={danger ? 'btn danger' : 'btn pri'}
              onClick={() => {
                onConfirm()
                onClose()
              }}
            >
              {confirm}
            </button>
          </Tooltip>
        </>
      }
    >
      <p>{message}</p>
    </Dialog>
  )
}
