import { useState, type ReactNode } from 'react'
import { activeSource } from '../storage/connect'
import { editsKept, hasUnsaved } from '../storage/sync'
import { Dialog } from './kit/Dialog'

/**
 * Wrap an action that replaces the open library. Nothing unsaved → it runs at once with `leaveUnsaved` false.
 * Unsaved edits → a dialog first: save and switch (true to the old behaviour), switch without saving (edits stay
 * in this device's cache and come back when the source reopens; "Discard" when they would not survive), or cancel.
 */
export function useSwitchGuard(): { guard(run: (leaveUnsaved: boolean) => void): void; dialog: ReactNode } {
  const [ask, setAsk] = useState<{ run(leave: boolean): void; name: string; kept: boolean } | null>(null)
  const close = () => setAsk(null)
  const pick = (leave: boolean) => {
    ask?.run(leave)
    close()
  }
  return {
    guard: (run) => {
      if (!hasUnsaved()) return run(false)
      setAsk({ run, name: activeSource()?.name ?? 'this library', kept: editsKept() })
    },
    dialog: ask && (
      <Dialog
        open
        title={`You have unsaved changes in ${ask.name}`}
        onClose={close}
        footer={
          <>
            <button type="button" className="btn" autoFocus onClick={close} title="Stay here (Esc)">
              Cancel
            </button>
            <button
              type="button"
              className={ask.kept ? 'btn' : 'btn danger'}
              onClick={() => pick(true)}
              title={ask.kept ? 'Switch now. The edits stay on this device and return when you reopen this library.' : 'Switch now. These edits are not kept anywhere and will be lost.'}
            >
              {ask.kept ? 'Switch without saving' : 'Discard and switch'}
            </button>
            <button type="button" className="btn pri" onClick={() => pick(false)} title="Save the edits first, then switch. If saving fails, nothing switches.">
              Save and switch
            </button>
          </>
        }
      >
        <p>{ask.kept ? 'Save them first, or switch and pick them up again when you reopen this library.' : 'They are not saved or kept on this device. Switching now would lose them.'}</p>
      </Dialog>
    ),
  }
}
