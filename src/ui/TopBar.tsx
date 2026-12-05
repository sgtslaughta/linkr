import { Menu, Search } from 'lucide-react'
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
}

export function TopBar({ query, onQuery, navOpen, onToggleNav }: Props) {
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
      <span className="sync" role="status" title={message || label}>
        <i style={{ background: color }} aria-hidden />
        <span>{label}</span>
      </span>
    </header>
  )
}
