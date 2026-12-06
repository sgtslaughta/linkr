import { useState, type KeyboardEvent } from 'react'
import { useLibrary } from '../store/library'
import {
  ACTION_LABELS, DEFAULT_SHORTCUTS, browserReserved, comboFromEvent, findConflicts, formatCombo, isMac, resolveShortcuts,
  type Action,
} from '../keys/keymap'
import { Dialog } from './kit/Dialog'

const GROUPS: [string, Action[]][] = [
  ['Move around', ['next', 'prev', 'open', 'openGroup', 'search']],
  ['Change', ['edit', 'trash', 'undo', 'redo', 'save']],
  ['Anywhere', ['palette', 'help']],
]
/** Keys the app uses outside the keymap. */
const FIXED: Record<string, string> = { m: 'Move to', escape: 'Close' }

type Note = { action: Action; text: string; alert: boolean }

/** Every combo of a binding, as the platform writes it. */
export const comboLabels = (combo: string, mac: boolean) => combo.trim().split(/\s+/).map((c) => formatCombo(c, mac))

/** The shortcut list, with per-action rebinding. Bindings live in settings.shortcuts (overrides only). */
export function KeyboardHelp({ open, onClose }: { open: boolean; onClose(): void }) {
  const overrides = useLibrary((s) => s.collection.settings.shortcuts)
  const readOnly = useLibrary((s) => s.readOnly)
  const [recording, setRecording] = useState<Action | null>(null)
  const [note, setNote] = useState<Note | null>(null)
  const mac = isMac()
  const map = resolveShortcuts(overrides ?? {})
  const changed = Object.keys(overrides ?? {}).length > 0

  const save = (a: Action, combo: string | null) =>
    useLibrary.getState().edit((d) => {
      if (combo === null || combo === DEFAULT_SHORTCUTS[a]) delete d.settings.shortcuts[a]
      else d.settings.shortcuts[a] = combo
    })

  const capture = (a: Action) => (e: KeyboardEvent) => {
    if (e.key === 'Tab') return // focus moves on; blur cancels
    e.preventDefault()
    e.stopPropagation() // Esc cancels the recording, not the dialog
    if (e.key === 'Escape') return setRecording(null)
    const combo = comboFromEvent(e.nativeEvent, mac)
    if (!combo) return // a modifier on its own: keep listening
    setRecording(null)
    const pair = findConflicts({ ...map, [a]: combo }, mac).find((p) => p.includes(a))
    const other = pair ? ACTION_LABELS[pair[0] === a ? pair[1] : pair[0]] : FIXED[combo]
    if (other) return setNote({ action: a, text: `Already used by ${other}`, alert: true })
    save(a, combo)
    const reserved = browserReserved(combo, mac)
    setNote(reserved ? { action: a, text: `Your browser may use ${formatCombo(combo, mac)} first.`, alert: false } : null)
  }

  const close = () => (setRecording(null), setNote(null), onClose())
  const footer = (
    <>
      <p className="note kh-foot">Shortcuts sync with your library file.</p>
      <button
        type="button"
        className="btn"
        disabled={!changed || readOnly}
        onClick={() => (useLibrary.getState().edit((d) => void (d.settings.shortcuts = {})), setNote(null))}
        title={changed ? 'Put every shortcut back to its default' : 'Every shortcut is already the default'}
      >
        Reset all
      </button>
    </>
  )

  return (
    <Dialog open={open} title="Keyboard shortcuts" onClose={close} footer={footer} className="kh">
      {GROUPS.map(([name, actions]) => (
        <table key={name} className="kh-t">
          <caption>{name}</caption>
          <tbody>
            {actions.map((a) => {
              const label = ACTION_LABELS[a]
              const rec = recording === a
              const mine = note?.action === a ? note : null
              return (
                <tr key={a} className={rec ? 'rec' : undefined}>
                  <th scope="row">{label}</th>
                  <td className="kh-keys">
                    {rec ? (
                      <span className="kh-rec" aria-hidden>Press keys… Esc to cancel</span>
                    ) : (
                      comboLabels(map[a], mac).map((k, i) => (
                        <span key={k}>
                          {i > 0 && <span className="kh-or"> or </span>}
                          <kbd>{k}</kbd>
                        </span>
                      ))
                    )}
                    {mine && (
                      <p role={mine.alert ? 'alert' : 'status'} className={mine.alert ? 'form-err' : 'note warn'}>
                        {mine.text}
                      </p>
                    )}
                  </td>
                  <td className="kh-act">
                    <button
                      type="button"
                      className={`btn${rec ? ' pri' : ''}`}
                      disabled={readOnly}
                      aria-label={rec ? `Recording a shortcut for ${label}. Press keys, or Esc to cancel` : 'Change'}
                      title={readOnly ? 'Read-only library: shortcuts cannot change' : `Record a new shortcut for ${label}`}
                      aria-description={rec ? undefined : 'The next keys you press become the shortcut'}
                      onClick={() => (setNote(null), setRecording(rec ? null : a))}
                      onKeyDown={rec ? capture(a) : undefined}
                      onBlur={() => rec && setRecording(null)}
                    >
                      {rec ? 'Press keys…' : 'Change'}
                    </button>
                    {overrides?.[a] && (
                      <button
                        type="button"
                        className="btn"
                        disabled={readOnly}
                        onClick={() => (save(a, null), setNote(null))}
                        title={`Back to ${comboLabels(DEFAULT_SHORTCUTS[a], mac).join(' or ')}`}
                      >
                        Reset
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ))}
    </Dialog>
  )
}
