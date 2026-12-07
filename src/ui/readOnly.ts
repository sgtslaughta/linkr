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

/** Why importing is off, or null when the library can be edited. */
export function useImportBlocked(): string | null {
  const readOnly = useLibrary((s) => s.readOnly)
  const newer = useLibrary((s) => s.collection.version > FORMAT_VERSION)
  return readOnly ? (newer ? READ_ONLY_NEWER : READ_ONLY_IMPORT) : null
}
