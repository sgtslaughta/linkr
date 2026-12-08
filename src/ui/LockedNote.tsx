import { LOCKED } from './readOnly'
import { Tooltip } from './tooltip/Tooltip'
import { requestUnlock } from './welcomeRequest'

/** The locked library's notice in the sidebar (T4). `unlock`: with its Unlock action (the Groups section only: one per screen beside the banner's). */
export function LockedNote({ unlock = false }: { unlock?: boolean }) {
  return (
    <div className="nav-none nav-status">
      <p role="status">{LOCKED}</p>
      {unlock && (
        <Tooltip label="Enter the passphrase to open this library">
          <button type="button" className="nav-link" onClick={requestUnlock}>Unlock</button>
        </Tooltip>
      )}
    </div>
  )
}
