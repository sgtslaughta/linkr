import { useLibrary, type SaveStatus as Status } from '../store/library'
import { useSources } from '../storage/connect'
import { grantFileAccess, needsFileAccess } from '../storage/sync'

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

/** The sync chip: "Saved · <source>" and friends. Clicking opens the dialog that resolves it, else Sources. */
export function SaveStatus({ onClick }: { onClick(s: Status): void }) {
  const status = useLibrary((s) => s.status)
  const message = useLibrary((s) => s.statusMessage)
  const name = useSources((s) => s.sources.find((x) => x.id === s.activeId)?.name)
  const allow = !!name && status === 'error' && needsFileAccess()
  const label = !name
    ? 'Sample · not saved'
    : allow
      ? 'Save · allow file access'
      : {
        idle: 'Opening…',
        saving: 'Saving…',
        saved: `Saved · ${name}`,
        unsaved: 'Unsaved changes',
        offline: 'Offline — will retry',
        conflict: 'Conflict — review',
        error: `Error — ${message || 'could not save'}`,
        locked: 'Locked',
      }[status]
  const tip = !name
    ? 'Nothing is saved yet. Choose where your library lives.'
    : allow
      ? 'Allow Linkr to save to this file'
      : (TIP[status] ?? (message ? `${message}. Open Sources` : 'Open Sources'))
  // the permission prompt needs this click's user activation: ask right here, not from a dialog later
  const click = () => (allow ? void grantFileAccess() : onClick(status))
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
