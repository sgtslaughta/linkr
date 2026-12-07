import { LOCKED } from './readOnly'
import { Tooltip } from './tooltip/Tooltip'
import { requestUnlock } from './welcomeRequest'

/** The locked library's notice with its way out (T4): the sidebar sections, in place of "No groups yet". */
export function LockedNote() {
  return (
    <div className="nav-none nav-status">
      <p role="status">{LOCKED}</p>
      <Tooltip label="Enter the passphrase to open this library">
        <button type="button" className="nav-link" onClick={requestUnlock}>Unlock</button>
      </Tooltip>
    </div>
  )
}
