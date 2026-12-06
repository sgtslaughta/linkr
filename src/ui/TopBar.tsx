import { Code, FolderPlus, Menu, Plus, Redo2, Search, Undo2 } from 'lucide-react'
import { useLibrary, type SaveStatus } from '../store/library'

const STATUS: Record<SaveStatus, [string, string]> = {
  idle: ['Ready', 'var(--ok)'],
  saving: ['Saving…', 'var(--warn)'],
  saved: ['Saved', 'var(--ok)'],
  offline: ['Offline', 'var(--warn)'],
  conflict: ['Conflict', 'var(--bad)'],
  error: ['Save failed', 'var(--bad)'],
  locked: ['Locked', 'var(--warn)'],
}

interface Props {
  query: string
  onQuery(q: string): void
  navOpen: boolean
  onToggleNav(): void
  /** undefined while there is no group to add to */
  onAddLink?: () => void
  onAddGroup(): void
  yamlOpen: boolean
  onToggleYaml(): void
}

export const READ_ONLY = 'Read-only library'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const

export function TopBar({ query, onQuery, navOpen, onToggleNav, onAddLink, onAddGroup, yamlOpen, onToggleYaml }: Props) {
  const { undo, redo } = useLibrary.getState()
  const canUndo = useLibrary((s) => s.canUndo)
  const canRedo = useLibrary((s) => s.canRedo)
  const readOnly = useLibrary((s) => s.readOnly)
  const linkWhy = readOnly ? READ_ONLY : onAddLink ? null : 'Add a group first'
  const status = useLibrary((s) => s.status)
  const message = useLibrary((s) => s.statusMessage)
  const [label, color] = STATUS[status]
  return (
    <header className="top">
      <button className="btn icon menu" aria-label="Groups" aria-expanded={navOpen} aria-controls="nav" onClick={onToggleNav}>
        <Menu size={16} strokeWidth={1.5} aria-hidden />
      </button>
      <div className="brand">Linkr</div>
      <label className="search">
        <Search size={16} strokeWidth={1.5} aria-hidden />
        <span className="sr-only">Search</span>
        <input
          id="search"
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search links, tags, shortnames…"
          autoComplete="off"
        />
        <kbd aria-hidden>/</kbd>
      </label>
      <div className="tools">
        <button className="btn icon" onClick={undo} disabled={!canUndo} aria-label="Undo" title="Undo (Ctrl+Z / ⌘Z)">
          <Undo2 {...I} />
        </button>
        <button className="btn icon" onClick={redo} disabled={!canRedo} aria-label="Redo" title="Redo (Ctrl+Y / ⇧⌘Z)">
          <Redo2 {...I} />
        </button>
        <button className="btn" onClick={onAddLink} disabled={!!linkWhy} aria-label="Add link" aria-describedby={linkWhy ? 'edit-hint' : undefined} title={linkWhy ?? 'Add a link to the current group'}>
          <Plus {...I} />
          <span className="lbl">Link</span>
        </button>
        <button className="btn" onClick={onAddGroup} disabled={readOnly} aria-label="Add group" aria-describedby={readOnly ? 'edit-hint' : undefined} title={readOnly ? READ_ONLY : 'Add a top-level group'}>
          <FolderPlus {...I} />
          <span className="lbl">Group</span>
        </button>
        <button className="btn" onClick={onToggleYaml} aria-pressed={yamlOpen} aria-label="YAML" title={yamlOpen ? 'Close the YAML editor' : 'Edit the library as YAML'}>
          <Code {...I} />
          <span className="lbl">YAML</span>
        </button>
      </div>
      <span className="sync" role="status" title={message || label}>
        <i style={{ background: color }} aria-hidden />
        <span>{label}</span>
      </span>
    </header>
  )
}
