import { useEffect, useRef, useState } from 'react'
import { useLibrary } from '../store/library'
import {
  ACTION_LABELS, DEFAULT_SHORTCUTS, IN_FIELD, browserReserved, isCommandCombo, comboFromEvent, findConflicts, formatCombo, isMac, resolveShortcuts,
  type Action,
} from '../keys/keymap'
import { Dialog } from './kit/Dialog'
import { Confirm } from './kit/Confirm'
import { Tooltip } from './tooltip/Tooltip'
import { gate } from './kit/gate'
import { READ_ONLY, useReadOnlyWhy } from './readOnly'

const GROUPS: [string, Action[]][] = [
  ['Move around', ['next', 'prev', 'open', 'openGroup', 'search']],
  ['Change', ['edit', 'trash', 'undo', 'redo', 'save']],
  ['Anywhere', ['palette', 'settings', 'help']],
]
/** Keys the app uses outside the keymap. */
const FIXED: Record<string, string> = { m: 'Move to', i: 'Link details', escape: 'Close', arrowup: 'Previous link', arrowdown: 'Next link' }
/** Keys that can't be changed, shown in their own table (combos as the platform writes them). */
const FIXED_ROWS: [label: string, pc: string, mac: string][] = [
  ['Move to', 'M', 'M'],
  ['Link details', 'I', 'I'],
  ['Select link', 'Space', 'Space'],
  ['Extend selection', 'Shift+Down or Shift+Up', '⇧↓ or ⇧↑'],
  ['Select all in the list', 'Ctrl+A', '⌘A'],
  ['Close or clear selection', 'Esc', 'Esc'],
]
export const NEED_COMMAND = 'Use a shortcut with Ctrl, ⌘ or Alt for this action.'

type Note = { action: Action; text: string; alert: boolean }

/** Every combo of a binding, as the platform writes it. */
export const comboLabels = (combo: string, mac: boolean) => combo.trim().split(/\s+/).map((c) => formatCombo(c, mac))

/** The shortcut list, with per-action rebinding. Bindings live in settings.shortcuts (overrides only). */
export function KeyboardHelp({ open, onClose }: { open: boolean; onClose(): void }) {
  const overrides = useLibrary((s) => s.collection.settings.shortcuts)
  const readOnly = useLibrary((s) => s.readOnly)
  const why = useReadOnlyWhy()
  const [recording, setRecording] = useState<Action | null>(null)
  const [note, setNote] = useState<Note | null>(null)
  const [askReset, setAskReset] = useState(false)
  const mac = isMac()
  const map = resolveShortcuts(overrides ?? {})
  const changed = Object.keys(overrides ?? {}).length > 0

  const save = (a: Action, combo: string | null) =>
    useLibrary.getState().edit((d) => {
      if (combo === null || combo === DEFAULT_SHORTCUTS[a]) delete d.settings.shortcuts[a]
      else d.settings.shortcuts[a] = combo
    })

  const capture = (a: Action, e: KeyboardEvent) => {
    if (e.key === 'Tab') return setRecording(null) // Tab moves focus on and ends the recording
    e.preventDefault()
    e.stopPropagation() // Esc cancels the recording, not the dialog
    if (e.key === 'Escape') return setRecording(null)
    const combo = comboFromEvent(e, mac)
    if (!combo) return // a modifier on its own: keep listening
    setRecording(null)
    const pair = findConflicts({ ...map, [a]: combo }, mac).find((p) => p.includes(a))
    const other = pair ? ACTION_LABELS[pair[0] === a ? pair[1] : pair[0]] : FIXED[combo]
    if (other) return setNote({ action: a, text: `Already used by ${other}`, alert: true })
    // These fire inside text fields too: a bare key there would be untypable.
    if (IN_FIELD.includes(a) && !isCommandCombo(combo)) return setNote({ action: a, text: NEED_COMMAND, alert: true })
    save(a, combo)
    const reserved = browserReserved(combo, mac)
    setNote(reserved ? { action: a, text: `Your browser may use ${formatCombo(combo, mac)} first.`, alert: false } : null)
  }
  // Listen on window, capture phase: Safari and Firefox on Mac do not focus a clicked button.
  const latest = useRef(capture)
  useEffect(() => {
    latest.current = capture
  })
  useEffect(() => {
    if (!recording) return
    const on = (e: KeyboardEvent) => latest.current(recording, e)
    // A click or focus outside the recording row ends it (a never-focused button gets no blur).
    const away = (e: Event) => (e.target as Element | null)?.closest?.(`[data-kh="${recording}"]`) || setRecording(null)
    window.addEventListener('keydown', on, true)
    window.addEventListener('mousedown', away, true)
    window.addEventListener('focusin', away, true)
    return () => {
      window.removeEventListener('keydown', on, true)
      window.removeEventListener('mousedown', away, true)
      window.removeEventListener('focusin', away, true)
    }
  }, [recording])

  const close = () => (setRecording(null), setNote(null), onClose())
  const footer = (
    <>
        <p className="note kh-foot">
          Shortcuts sync with your library file. <a href="#/help/how-it-works">How Linkr works</a> · <a href="#/help">All topics</a>
        </p>
        <Tooltip label={changed ? 'Put every shortcut back to its default' : 'Every shortcut is already the default'}>
          <button
            type="button"
            className="btn"
            {...gate(!changed || readOnly, () => setAskReset(true))}
          >
            Reset all
          </button>
        </Tooltip>
    </>
  )

  return (
    <>
    <Dialog open={open} title="Keyboard shortcuts" onClose={close} footer={footer} className="kh" initialFocus={(d) => d.querySelector('.modal-h button')}>
      <div className="sr-only" role="alert">{note?.alert ? note.text : ''}</div>
      <div className="sr-only" role="status" aria-label="Shortcut notes">{note && !note.alert ? note.text : ''}</div>
      {GROUPS.map(([name, actions]) => (
        <table key={name} className="kh-t">
          <caption>{name}</caption>
          <tbody>
            {actions.map((a) => {
              const label = ACTION_LABELS[a]
              const rec = recording === a
              const mine = note?.action === a ? note : null
              return (
                <tr key={a} data-kh={a} className={rec ? 'rec' : undefined}>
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
                      <p aria-hidden className={`kh-note ${mine.alert ? 'form-err' : 'note warn'}`}>
                        {mine.text}
                      </p>
                    )}
                  </td>
                  <td className="kh-act">
                    <Tooltip label={readOnly ? (why ?? READ_ONLY) : `Record a new shortcut for ${label}`}>
                      <button
                        type="button"
                        className={`btn${rec ? ' pri' : ''}`}
                        {...gate(readOnly, () => (setNote(null), setRecording(rec ? null : a)))}
                        aria-label={rec ? `Recording a shortcut for ${label}. Press keys, or Esc to cancel` : `Change ${label}`}
                        aria-description={rec ? undefined : 'The next keys you press become the shortcut'}
                        onBlur={() => rec && setRecording(null)}
                      >
                        {rec ? 'Press keys…' : 'Change'}
                      </button>
                    </Tooltip>
                    {overrides?.[a] && (
                      <Tooltip label={`Back to ${comboLabels(DEFAULT_SHORTCUTS[a], mac).join(' or ')}`}>
                        <button
                          type="button"
                          className="btn"
                          {...gate(readOnly, () => (save(a, null), setNote(null)))}
                          aria-label={`Reset ${label}`}
                          aria-description="Puts the default shortcut back"
                        >
                          Reset
                        </button>
                      </Tooltip>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ))}
      <table className="kh-t">
        <caption>Fixed keys</caption>
        <tbody>
          {FIXED_ROWS.map(([label, pc, m]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td className="kh-keys"><kbd>{mac ? m : pc}</kbd></td>
              <td className="kh-act" />
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
    {askReset && (
      <Confirm
        title="Reset all shortcuts?"
        message="Every shortcut goes back to its default. Ctrl+Z undoes it."
        confirm="Reset all"
        confirmTitle="Put every shortcut back to its default"
        onConfirm={() => (useLibrary.getState().edit((d) => void (d.settings.shortcuts = {})), setNote(null))}
        onClose={() => setAskReset(false)}
      />
    )}
    </>
  )
}
