import { FORMAT_VERSION } from '../model/types'
import { useLibrary } from '../store/library'

/** Why a control is off in a read-only library, with the way out (P1-147, Q13): tooltips and menus. */
export const READ_ONLY = 'Read-only library: Save a copy… to edit'
/** The same, as a sentence in a note or message. */
export const READ_ONLY_REASON = 'This library is read-only. Save a copy to edit it.'
/** Add link with no group to put it in (P1-045). */
export const NEED_GROUP = 'Add a group first: links live in groups'
export const READ_ONLY_NEWER = 'This file was made by a newer Linkr: read-only'
export const READ_ONLY_IMPORT = READ_ONLY
/** A locked (encrypted, not yet unlocked) library (T4): the one wording everywhere, never "read-only" or "empty". */
export const LOCKED = 'Library locked — unlock to see and edit it'
export const useLocked = () => useLibrary((s) => s.status === 'locked')

/** Why editing is off (locked, a newer file, or read-only), as a tooltip; null when the library can be edited. */
export function useReadOnlyWhy(): string | null {
  const readOnly = useLibrary((s) => s.readOnly)
  const newer = useLibrary((s) => s.collection.version > FORMAT_VERSION)
  const locked = useLocked()
  return readOnly ? (locked ? LOCKED : newer ? READ_ONLY_NEWER : READ_ONLY_IMPORT) : null
}
/** Why importing is off, or null when the library can be edited. */
export const useImportBlocked = useReadOnlyWhy
