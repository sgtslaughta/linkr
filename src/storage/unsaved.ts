import { useLibrary } from '../store/library'
import { draftPending, flushEdits } from './draft'

/** What sync.ts tells this module about the open session (it owns the session; this only reads). */
interface Probe {
  /** Something trustworthy has loaded. */
  ready: boolean
  canWrite: boolean
  /** Edits the source doesn't hold yet. */
  dirty: boolean
  /** The source only saves when asked (a file that downloads). */
  download: boolean
  /** A draft write failed: the edits live only in memory. */
  draftLost: boolean
  /** The cached entry was unreadable and couldn't be set aside. */
  keepCache: boolean
  /** Encrypted with no passphrase: nothing can be sealed to the cache. */
  locked: boolean
}
let probe: () => Probe | null = () => null
export const setProbe = (p: () => Probe | null): void => void (probe = p)

const readOnly = () => useLibrary.getState().readOnly

/** Edits the source doesn't hold yet (never for a read-only library, a sample or no source). */
export const hasUnsaved = (): boolean => {
  const p = probe()
  return !!p?.ready && p.canWrite && !readOnly() && p.dirty
}

/** The source only saves when asked. */
export const savesOnRequest = (): boolean => !!probe()?.download

/** Unsaved edits would survive leaving this source: the device cache holds (or is about to hold) them. */
export const editsKept = (): boolean => {
  const p = probe()
  return !!p && !p.draftLost && !p.keepCache && !p.locked
}

/** Why a switch that keeps edits on this device was refused. */
export const keepFailed = (reason: string): string =>
  `Couldn't keep your edits on this device: ${reason}. Save first or choose Discard.`

/** Closing the tab now could lose edits: they are unsaved and no finished device copy holds them. */
export function unloadRisk(): boolean {
  const p = probe()
  if (!p?.ready || readOnly() || !p.dirty) return false
  return p.draftLost || draftPending() || p.keepCache || p.locked
}

// once per page, even when this module is hot-reloaded
const g = globalThis as { linkrUnloadGuard?: boolean }
if (!g.linkrUnloadGuard) {
  g.linkrUnloadGuard = true
  window.addEventListener('beforeunload', (e) => {
    flushEdits() // best effort: the write may not land before the page goes
    if (!unloadRisk()) return
    e.preventDefault()
    e.returnValue = '' // older browsers need this to show the prompt
  })
}
