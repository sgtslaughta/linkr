import { Code, Database, FolderPlus, Menu, Palette, Plus, Redo2, Search, Undo2 } from 'lucide-react'
import { useLibrary, type SaveStatus as Status } from '../store/library'
import { LogoMark } from './LogoMark'
import { SaveStatus } from './SaveStatus'
import { useShortcutHint } from '../keys/useShortcutHint'
import { LibraryMenu, type LibraryMenuProps } from './LibraryMenu'
import { DensityControl } from './DensityControl'
import { TopMore } from './TopMore'
import { useFolded } from './topFold'
import { HelpLink } from './help/HelpLink'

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
  onSources(): void
  onAppearance(): void
  /** The sync chip was clicked in this state. */
  onStatus(s: Status): void
  menu: LibraryMenuProps
}

export const READ_ONLY = 'Read-only library'
/** Tooltip suffix for view settings that apply to this session only. */
const NOT_SAVED = 'Read-only library: kept on this device'
/** Keep in step with the collapsed-search breakpoint in layout.css. */
const NARROW = '(max-width: 520px)'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const

export function TopBar({ query, onQuery, navOpen, onToggleNav, onAddLink, onAddGroup, yamlOpen, onToggleYaml, onSources, onAppearance, onStatus, menu }: Props) {
  const { undo, redo } = useLibrary.getState()
  const canUndo = useLibrary((s) => s.canUndo)
  const canRedo = useLibrary((s) => s.canRedo)
  const blocked = useLibrary((s) => s.loading || s.openFailed)
  const readOnly = useLibrary((s) => s.readOnly) || blocked
  const why = blocked ? 'Available once your library has opened' : READ_ONLY
  const undoKey = useShortcutHint('undo')
  const redoKey = useShortcutHint('redo')
  const folded = useFolded()
  const undoTip = `Undo (${undoKey})`
  const redoTip = `Redo (${redoKey})`
  const linkWhy = readOnly ? why : onAddLink ? null : 'Add a group first'
  return (
    <header className="top">
      <button className="btn icon menu" aria-label="Show groups" title="Show or hide the groups · Esc closes" aria-expanded={navOpen} aria-controls="nav" onClick={onToggleNav}>
        <Menu size={16} strokeWidth={1.5} aria-hidden />
      </button>
      <div className="brand">
        <LogoMark />
        <span>Linkr</span>
      </div>
      <label className="search" data-tour="search">
        <Search size={16} strokeWidth={1.5} aria-hidden />
        <span className="sr-only">Search</span>
        <input
          id="search"
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            // Phones: the field spreads over the tools while focused; Escape folds it back and keeps the query.
            if (e.key !== 'Escape' || !window.matchMedia?.(NARROW).matches) return
            e.preventDefault()
            e.currentTarget.blur()
          }}
          placeholder="Search links, tags, shortnames…"
          autoComplete="off"
        />
        <kbd aria-hidden>/</kbd>
      </label>
      <HelpLink topic="search-operators" tour="help" />
      {/* Four quiet groups split by hairlines: history | create | view | settings */}
      <div className="tools">
        {!folded.has('history') && (
          <div className="tg" role="group" aria-label="History">
            <button className="btn icon" onClick={undo} disabled={!canUndo} aria-label="Undo" title={undoTip}>
              <Undo2 {...I} />
            </button>
            <button className="btn icon" onClick={redo} disabled={!canRedo} aria-label="Redo" title={redoTip}>
              <Redo2 {...I} />
            </button>
          </div>
        )}
        <div className="tg" role="group" aria-label="Create" data-tour="add">
          <button className="btn" onClick={onAddLink} disabled={!!linkWhy} aria-label="Add link" title={linkWhy ?? 'Add a link to the current group'}>
            <Plus {...I} />
            <span className="lbl">Link</span>
          </button>
          <button className="btn" onClick={onAddGroup} disabled={readOnly} aria-label="Add group" title={readOnly ? why : 'Add a top-level group'}>
            <FolderPlus {...I} />
            <span className="lbl">Group</span>
          </button>
        </div>
        {!(folded.has('yaml') && folded.has('density') && folded.has('appearance')) && (
          <div className="tg" role="group" aria-label="View">
            {!folded.has('yaml') && (
              <button className="btn" onClick={onToggleYaml} aria-pressed={yamlOpen} data-tour="yaml" aria-label="YAML" title={yamlOpen ? 'Close the YAML editor' : 'Edit the library as YAML'}>
                <Code {...I} />
                <span className="lbl">YAML</span>
              </button>
            )}
            {!folded.has('density') && <DensityControl readOnly={readOnly} readOnlyTip={NOT_SAVED} />}
            {!folded.has('appearance') && (
              <button className="btn" onClick={onAppearance} data-tour="appearance" aria-label="Appearance" title="Theme, colors, type and layout · changes show live">
                <Palette {...I} />
                <span className="lbl">Appearance</span>
              </button>
            )}
          </div>
        )}
        <div className="tg" role="group" aria-label="Settings">
          <LibraryMenu {...menu} />
          {!folded.has('sources') && (
            <button className="btn" onClick={onSources} aria-label="Sources" title="Where your library is saved: switch, add, encrypt or save to another place">
              <Database {...I} />
              <span className="lbl">Sources</span>
            </button>
          )}
          {folded.size > 0 && (
            <TopMore
              folded={folded}
              readOnly={readOnly}
              readOnlyTip={NOT_SAVED}
              undo={{ run: undo, off: !canUndo, tip: undoTip }}
              redo={{ run: redo, off: !canRedo, tip: redoTip }}
              yamlOpen={yamlOpen}
              onToggleYaml={onToggleYaml}
              onAppearance={onAppearance}
              onSources={onSources}
            />
          )}
        </div>
      </div>
      <SaveStatus onClick={onStatus} />
    </header>
  )
}
