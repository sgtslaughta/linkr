import { FORMAT_VERSION } from '../model/types'
import { useLibrary } from '../store/library'

export const READ_ONLY_NEWER = 'This file was made by a newer Linkr: read-only'
export const READ_ONLY_IMPORT = 'Read-only library: import into one you can edit'

/** Why importing is off, or null when the library can be edited. */
export function useImportBlocked(): string | null {
  const readOnly = useLibrary((s) => s.readOnly)
  const newer = useLibrary((s) => s.collection.version > FORMAT_VERSION)
  return readOnly ? (newer ? READ_ONLY_NEWER : READ_ONLY_IMPORT) : null
}
