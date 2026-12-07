import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { EmptyState } from './kit/EmptyState'

/** Fill an empty library with the sample collection, as one undoable edit. A library that has groups is never touched. */
export function loadSample() {
  useLibrary.getState().edit((d) => {
    if (d.groups.length) return
    d.groups = structuredClone(SAMPLE.groups)
    d.settings.tags = { ...structuredClone(SAMPLE.settings.tags), ...d.settings.tags }
  })
}

/** A library with no groups: the three ways to start. Read-only libraries get the text alone. */
export function LibraryEmpty({ readOnly, onAdd, onImport }: { readOnly: boolean; onAdd(): void; onImport(): void }) {
  return (
    <EmptyState
      title="No links yet"
      helper="Add your first link, import your browser bookmarks, or explore the sample collection."
      actions={readOnly ? undefined : [{ label: 'Add link', onClick: onAdd }, { label: 'Import bookmarks', onClick: onImport }, { label: 'Load sample', onClick: loadSample }]}
      help="getting-started"
    />
  )
}

/** A search with no results. */
export function NoMatch({ query, onClear }: { query: string; onClear(): void }) {
  return (
    <EmptyState title={`No links match “${query.trim()}”`} helper="Check the spelling or remove a filter." actions={[{ label: 'Clear search', onClick: onClear }]} help="search-operators" />
  )
}

/** A smart collection whose query finds nothing. */
export function SmartEmpty({ query, onEdit }: { query: string; onEdit(): void }) {
  return (
    <EmptyState title="Nothing matches this collection yet" helper={<>Its query is <code>{query.trim()}</code>.</>} actions={[{ label: 'Edit query', onClick: onEdit }]} help="smart-collections" />
  )
}
