import { SAMPLE } from '../sample'
import { boot, useSources } from '../storage/connect'
import { useLibrary } from '../store/library'
import { BookmarkletPrompt } from './BookmarkletTip'
import { EmptyState, Typed } from './kit/EmptyState'
import { toast } from './kit/toast'

/** Fill an empty library with the demo links, as one undoable edit. A library that has groups is never touched. */
export function loadSample() {
  useLibrary.getState().edit((d) => {
    if (d.groups.length) return
    d.groups = structuredClone(SAMPLE.groups)
    d.settings.tags = { ...structuredClone(SAMPLE.settings.tags), ...d.settings.tags }
  })
}

/** A library with no groups: the three ways to start. Read-only libraries get the text alone; a locked one, Unlock (P2-040). */
export function LibraryEmpty({ readOnly, onAdd, onImport, onUnlock }: { readOnly: boolean; onAdd(): void; onImport(): void; onUnlock?(): void }) {
  const locked = useLibrary((s) => s.status === 'locked')
  if (locked)
    return <EmptyState title="Library locked" helper="Enter its passphrase to see your links." actions={onUnlock && [{ label: 'Unlock', onClick: onUnlock }]} help="encryption" />
  return (
    <EmptyState
      title="No links yet"
      helper="Add your first link, import your bookmarks, or load the demo links."
      actions={readOnly ? undefined : [{ label: 'Add link', onClick: onAdd }, { label: 'Import bookmarks', onClick: onImport }, { label: 'Load demo links', onClick: loadSample }]}
      help="getting-started"
      foot={readOnly ? undefined : <BookmarkletPrompt />}
    />
  )
}

/** A group with nothing in it: add a link, or rename or trash the group itself (they were only in the sidebar's menu). */
export function GroupEmpty({ name, onAdd, onRename, onTrash }: { name: string; onAdd(): void; onRename(): void; onTrash(): void }) {
  return (
    <EmptyState
      title={`${name} is empty`}
      helper="Drag links here or add one."
      actions={[{ label: 'Add link', onClick: onAdd }, { label: 'Rename group', onClick: onRename }, { label: 'Move to Trash', onClick: onTrash }]}
      foot={<BookmarkletPrompt />}
    />
  )
}

/** A search with no results. The filter hint only when the query has one (`tag:`, `is:`…). */
export function NoMatch({ query, onClear }: { query: string; onClear(): void }) {
  const filtered = /(^|\s)-?[a-z]+:/i.test(query)
  return (
    <EmptyState title={<>No links match <Typed text={query.trim()} /></>} helper={filtered ? 'Check the spelling or remove a filter.' : 'Check the spelling or try fewer words.'} actions={[{ label: 'Clear search', onClick: onClear }]} help="search-operators" />
  )
}

/** A smart collection whose query finds nothing. */
export function SmartEmpty({ query, onEdit }: { query: string; onEdit(): void }) {
  return (
    <EmptyState title="Nothing matches this collection yet" helper={<>No links match its query <code>{query.trim()}</code> yet.</>} actions={[{ label: 'Edit query', onClick: onEdit }]} help="smart-collections" />
  )
}

/** The source could not be opened and nothing is cached: say so, instead of offering an empty library to fill. */
export function OpenFailed({ onSources }: { onSources(): void }) {
  const name = useSources((s) => s.sources.find((x) => x.id === s.activeId)?.name)
  return (
    <EmptyState
      title={name ? `Couldn't open ${name}` : "Couldn't open your library"}
      helper="Linkr couldn't reach your storage. Your library hasn't changed."
      actions={[{ label: 'Try again', onClick: () => void boot().catch(() => toast.error("Couldn't try again. Choose Open Sources to check the connection.")) }, { label: 'Open Sources', onClick: onSources }]}
      help="troubleshooting"
    />
  )
}
