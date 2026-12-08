import type { CSSProperties } from 'react'
import { CircleAlert, Eye, GitMerge, Lock, Save, WifiOff, type LucideIcon } from 'lucide-react'
import { useLibrary, type SaveStatus as Status } from '../store/library'
import { useSources } from '../storage/connect'
import { AT_RISK, SAVE_TO_DOWNLOAD, updatedFrom } from '../storage/messages'
import { grantFileAccess, needsFileAccess } from '../storage/sync'
import { Tip } from './tooltip/Tip'
import { DemoChip } from './DemoChip'
import { HelpLink } from './help/HelpLink'
import { ASK_OK } from './Banner'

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

/** Shape beside colour (WCAG 1.4.1): states that need action get a glyph; saving pulses (CSS); the rest are dots. */
const GLYPH: Partial<Record<Status, LucideIcon>> = { error: CircleAlert, conflict: GitMerge, offline: WifiOff, locked: Lock }
/** Compact mode (below 1020px) drops the text but keeps one word for every state but Saved (the plain dot). */
const SHORT: Partial<Record<Status, string>> = {
  idle: 'Opening',
  saving: 'Saving',
  unsaved: 'Unsaved',
  offline: 'Offline',
  error: 'Not saved',
  conflict: 'Conflict',
  locked: 'Locked',
}

/** A full top bar (1020–1599px) shows one word; the whole label stays in the tooltip and aria-label. */
const MID: Record<Status, string> = {
  idle: 'Opening…',
  saving: 'Saving…',
  saved: 'Saved',
  unsaved: 'Unsaved',
  offline: 'Offline',
  conflict: 'Conflict',
  error: 'Not saved',
  locked: 'Locked',
}

const TIP: Partial<Record<Status, string>> = {
  conflict: 'Review the conflicting edits',
  locked: 'Enter the passphrase to unlock',
}


function labelFor(status: Status, message: string, name: string, allow: boolean, loading: boolean): string {
  if (allow) {
    // a later error must stay visible next to the pending permission request
    const other = status === 'error' && message && !message.startsWith(ASK_OK)
    return other ? `Not saved — ${message} · Allow saving` : 'Allow saving'
  }
  return {
    idle: loading ? 'Opening…' : `Checking ${name} for changes…`,
    saving: 'Saving…',
    // "Updated from <source>" after a silent reload of an outside change
    saved: message || `Saved · ${name}`,
    unsaved: message === SAVE_TO_DOWNLOAD ? 'Unsaved · Save to download' : 'Unsaved changes',
    offline: message.includes(AT_RISK) ? "Offline — don't close this tab" : 'Offline — will retry',
    conflict: 'Conflict — review',
    error: `Not saved — ${message || 'could not save'}`,
    locked: 'Locked',
  }[status]
}

/** The sync chip: "Saved · <source>" and friends. Clicking opens the dialog that resolves it, else Sources. */
export function SaveStatus({ onClick, demoFolded = false }: { onClick(s: Status): void; demoFolded?: boolean }) {
  const status = useLibrary((s) => s.status)
  const message = useLibrary((s) => s.statusMessage)
  const loading = useLibrary((s) => s.loading)
  const name = useSources((s) => s.sources.find((x) => x.id === s.activeId)?.name)
  // a read-only library that opened fine is not "Saved": nothing is ever written
  const readOnly = useLibrary((s) => s.readOnly)
  const sample = useSources((s) => s.sample)
  const viewOnly = readOnly && !sample && status === 'saved'
  const allow = !!name && (status === 'error' || status === 'offline') && needsFileAccess()
  if (!name) return <DemoChip folded={demoFolded} />
  const label = viewOnly ? `Read-only · ${name}` : labelFor(status, message, name, allow, loading)
  const action = allow
    ? 'Allow Linkr to save to this file'
    : status === 'unsaved'
      ? 'Save now'
      : (TIP[status] ?? 'Open Sources')
  const tip = `${label}${/[….]$/.test(label) ? ' ' : '. '}${action}`
  const mid = viewOnly ? 'Read-only' : allow ? 'Allow saving' : status === 'saved' && message.startsWith(updatedFrom('')) ? 'Updated' : MID[status]
  // Saving here, not from a dialog: the permission prompt and the download need this click's user activation
  const color = viewOnly || allow ? 'var(--fg-2)' : COLOR[status]
  // a pending permission is a step, not a failure (P3-073): neutral glyph and colour, as the banner
  const Glyph = viewOnly ? Eye : allow ? Save : GLYPH[status]
  const short = viewOnly ? 'Read-only' : allow ? 'Allow saving' : SHORT[status]
  const click = () => (allow || status === 'unsaved' ? void grantFileAccess() : onClick(status))
  return (
    <>
      <Tip id="status" label={tip}>
        <button type="button" className="sync" data-tour="status" data-short={short ? '' : undefined} onClick={click} aria-label={`Sync: ${label}`}>
          {Glyph ? <Glyph size={14} strokeWidth={2} aria-hidden style={{ color }} /> : <i data-s={status} style={{ '--c': color } as CSSProperties} aria-hidden />}
          <span className="sync-long" aria-hidden>{label}</span>
          <span className="sync-mid" aria-hidden>{mid}</span>
          {short && <span className="sync-short" aria-hidden>{short}</span>}
        </button>
      </Tip>
      <span className="sr-only" role="status">{`Sync: ${label}`}</span>
      {status === 'error' && <HelpLink topic="troubleshooting" />}
    </>
  )
}
