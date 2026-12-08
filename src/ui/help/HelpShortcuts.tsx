import { ACTIONS, ACTION_LABELS, DEFAULT_SHORTCUTS, isMac, resolveShortcuts } from '../../keys/keymap'
import { useLibrary } from '../../store/library'
import { useUi } from '../../store/ui'
import { comboLabels } from '../KeyboardHelp'
import { Tooltip } from '../tooltip/Tooltip'

/** The end of the `keyboard-shortcuts` topic: what this library changed (read-only) and the way to change more. */
export function HelpShortcuts() {
  const overrides = useLibrary((s) => s.collection.settings.shortcuts)
  const mac = isMac()
  const map = resolveShortcuts(overrides ?? {})
  const changed = ACTIONS.filter((a) => map[a] !== DEFAULT_SHORTCUTS[a])
  const change = () => {
    useUi.getState().closeHelp()
    useUi.getState().openDialog('keyboard')
  }
  return (
    <>
      {changed.length > 0 && (
        <>
          <h4>Your changes</h4>
          <table className="help-keys">
            <tbody>
              {changed.map((a) => (
                <tr key={a}>
                  <th scope="row">{ACTION_LABELS[a]}</th>
                  <td>
                    {comboLabels(map[a], mac).map((k) => (
                      <kbd key={k}>{k}</kbd>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <Tooltip label="Record new shortcuts, or put the defaults back">
        <button type="button" className="btn" onClick={change}>
          Change shortcuts…
        </button>
      </Tooltip>
    </>
  )
}
