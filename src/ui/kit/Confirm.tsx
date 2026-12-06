import { Dialog } from './Dialog'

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
          <button type="button" className="btn" onClick={onClose} title="Keep everything as it is (Esc)" autoFocus>
            Cancel
          </button>
          <button
            type="button"
            className={danger ? 'btn danger' : 'btn pri'}
            title={confirmTitle}
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {confirm}
          </button>
        </>
      }
    >
      <p>{message}</p>
    </Dialog>
  )
}
