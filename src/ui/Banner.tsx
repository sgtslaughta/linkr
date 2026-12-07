import type { ReactNode } from 'react'
import { FORMAT_VERSION } from '../model/types'
import { keepSampleCopy, useSources } from '../storage/connect'
import { AT_RISK } from '../storage/messages'
import { grantFileAccess, hasUnsaved, needsFileAccess } from '../storage/sync'
import { useLibrary } from '../store/library'
import { toast } from './kit/toast'
import { Tooltip } from './tooltip/Tooltip'

interface Props {
  demo: boolean
  /** Unlock a locked library (the passphrase dialog). */
  onUnlock(): void
  onSources(): void
  /** The Sources wizard, to save the library somewhere it can be edited. */
  onSaveCopy(): void
}

function Bar({ tag, text, children }: { tag: string; text: string; children?: ReactNode }) {
  return (
    <div className="banner" role="note">
      <span className="banner-tag">{tag}</span>
      <span>{text}</span>
      {children}
    </div>
  )
}

const btn = (label: string, tip: string, run: () => void, pri = false) => (
  <Tooltip label={tip}>
    <button type="button" className={pri ? 'btn pri' : 'btn'} onClick={run}>
      {label}
    </button>
  </Tooltip>
)

/** The start of the permission message (storage/file.ts, writeProbe.ts): a pending OK, not a failure. */
export const ASK_OK = 'Linkr needs your OK'

/** One sentence: no trailing period doubled. */
const sentence = (m: string) => (m.trim() ? `${m.trim().replace(/\.+$/, '')}.` : '')

/**
 * Why a save failed (or what else went wrong) and what to do, in words that stay on screen (touch has no tooltips).
 * "Couldn't save" and "kept in this tab" only while edits really are unsaved; other errors show as they are.
 */
function trouble(status: 'error' | 'offline', message: string, unsaved: boolean): string {
  if (status === 'offline') return message.includes(AT_RISK) ? `You're offline. ${AT_RISK}` : "You're offline. Linkr saves again when you're back online."
  if (!unsaved) return sentence(message) || 'Something went wrong with this source.'
  return `Couldn't save: ${sentence(message) || 'the source did not answer.'} Your edits are kept in this tab.`
}

/** The notice under the top bar, or null: the demo, an opening or locked source, a failed save, or a read-only library. */
export function Banner({ demo, onUnlock, onSources, onSaveCopy }: Props) {
  const ready = useSources((s) => s.ready) || demo
  const hasSource = useSources((s) => !!s.activeId)
  const sample = useSources((s) => s.sample)
  const readOnly = useLibrary((s) => s.readOnly)
  const openFailed = useLibrary((s) => s.openFailed)
  const status = useLibrary((s) => s.status)
  const message = useLibrary((s) => s.statusMessage)
  const newer = useLibrary((s) => s.collection.version > FORMAT_VERSION)
  if (!ready) return null
  if (!hasSource) {
    const keep = () => keepSampleCopy().catch(() => toast.error('This browser would not let Linkr store data. Private windows can block it. Try a normal window.'))
    return (
      <Bar tag="Demo" text="Demo library: changes aren't saved. Keep it in this browser, or choose Get started to pick where your library lives.">
        {btn('Keep in this browser', 'Save the demo as it is now, as a library in this browser', keep)}
      </Bar>
    )
  }
  if (status === 'locked') return <Bar tag="Locked" text="Your library is locked. Enter its passphrase to open it.">{btn('Unlock', 'Enter the passphrase', onUnlock, true)}</Bar>
  if ((status === 'error' || status === 'offline') && !openFailed && !sample) {
    // a pending browser permission is a step, not an error (P2-022): neutral note, one action
    if (needsFileAccess() && (!message || message.startsWith(ASK_OK)))
      return (
        <Bar tag="Permission" text={sentence(message) || `${ASK_OK} to save. Choose Allow saving.`}>
          {btn('Allow saving', 'Let Linkr save to this file', () => void grantFileAccess(), true)}
        </Bar>
      )
    const unsaved = hasUnsaved()
    return (
      <div className="banner" role="alert">
        {/* a failed save is red, as the chip's error glyph (P2-079); offline stays the yellow sign */}
        <span className={status === 'error' ? 'banner-tag bad' : 'banner-tag'}>{status === 'offline' ? 'Offline' : unsaved ? 'Not saved' : 'Error'}</span>
        <span>{trouble(status, message, unsaved)}</span>
        {btn('Try again', 'Save now', () => void grantFileAccess())}
        {btn('Open Sources', 'Check the connection', onSources)}
      </div>
    )
  }
  if (!readOnly) return null
  // a chosen source has not loaded: the list shows skeletons (Shell), never the sample as if it were the library
  if (sample)
    return status === 'error' || status === 'offline'
      ? <Bar tag="Not open" text={`Your library couldn't be opened. ${message}`}>{btn('Open Sources', 'Check the connection', onSources)}</Bar>
      : <Bar tag="Opening" text="Opening your library…" />
  return (
    <Bar tag="Read-only" text={newer ? 'This file was made by a newer Linkr. Read-only.' : 'This library is read-only. Save a copy to edit it.'}>
      {!newer && btn('Save a copy…', 'Choose a place where the library can be edited', onSaveCopy, true)}
    </Bar>
  )
}
