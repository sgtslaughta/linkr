import { useLibrary, type SaveStatus as Status } from '../store/library'
import { useSources } from '../storage/connect'
import { AT_RISK, SAVE_TO_DOWNLOAD, grantFileAccess, needsFileAccess } from '../storage/sync'

const COLOR: Record<Status, string> = {
  idle: 'var(--fg-3)',
  saving: 'var(--warn)',
  saved: 'var(--ok)',
  unsaved: 'var(--warn)',
  offline: 'var(--warn)',
  conflict: 'var(--bad)',
  error: 'var(--bad)',
  locked: 'var(--warn)',
}

const TIP: Partial<Record<Status, string>> = {
  conflict: 'Review the conflicting edits',
  locked: 'Enter the passphrase to unlock',
}

const PERMISSION = "Linkr can't"

function labelFor(status: Status, message: string, name: string, allow: boolean): string {
  if (allow) {
    // a later error must stay visible next to the pending permission request
    const other = status === 'error' && message && !message.startsWith(PERMISSION)
    return other ? `Error — ${message} · Save to allow access` : 'Save · allow file access'
  }
  return {
    idle: 'Opening…',
    saving: 'Saving…',
    saved: `Saved · ${name}`,
    unsaved: message === SAVE_TO_DOWNLOAD ? 'Unsaved · Save to download' : 'Unsaved changes',
    offline: message.includes(AT_RISK) ? "Offline — don't close this tab" : 'Offline — will retry',
    conflict: 'Conflict — review',
    error: `Error — ${message || 'could not save'}`,
    locked: 'Locked',
  }[status]
}

/** The sync chip: "Saved · <source>" and friends. Clicking opens the dialog that resolves it, else Sources. */
export function SaveStatus({ onClick }: { onClick(s: Status): void }) {
  const status = useLibrary((s) => s.status)
  const message = useLibrary((s) => s.statusMessage)
  const name = useSources((s) => s.sources.find((x) => x.id === s.activeId)?.name)
  const allow = !!name && (status === 'error' || status === 'offline') && needsFileAccess()
  const label = name ? labelFor(status, message, name, allow) : 'Sample · not saved'
  const tip = !name
    ? 'Nothing is saved yet. Choose where your library lives.'
    : allow
      ? 'Allow Linkr to save to this file'
      : status === 'unsaved'
        ? 'Save now'
        : (TIP[status] ?? (message ? `${message}. Open Sources` : 'Open Sources'))
  // Saving here, not from a dialog: the permission prompt and the download need this click's user activation
  const click = () => (allow || (name && status === 'unsaved') ? void grantFileAccess() : onClick(status))
  return (
    <>
      <button type="button" className="sync" onClick={click} title={tip} aria-label={`Sync: ${label}`}>
        <i style={{ background: COLOR[status] }} aria-hidden />
        <span aria-hidden>{label}</span>
      </button>
      <span className="sr-only" role="status">{`Sync: ${label}`}</span>
    </>
  )
}
