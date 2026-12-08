import { ChevronDown, Code, Database, FolderPlus, Menu, Palette, Plus, Redo2, Search, Settings, Undo2 } from 'lucide-react'
import { BLOCKED, useBlocked, useLibrary, type SaveStatus as Status } from '../store/library'
import { LogoMark } from './LogoMark'
import { SaveStatus } from './SaveStatus'
import { Tip } from './tooltip/Tip'
import { LibraryMenu, type LibraryMenuProps } from './LibraryMenu'
import { DensityControl } from './DensityControl'
import { TopMore } from './TopMore'
import { useFolded } from './topFold'
import { HelpLink } from './help/HelpLink'
import { NEED_GROUP, READ_ONLY, useImportBlocked, useReadOnlyWhy } from './readOnly'
import { navigate } from '../app/route'
import { MenuButton } from './kit/Menu'
import { TIPS } from '../help/tips'
import { useSources } from '../storage/connect'
import { useUi } from '../store/ui'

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

export { READ_ONLY } from './readOnly'
/** Keep in step with the collapsed-search breakpoint in layout.css. */
const NARROW = '(max-width: 520px)'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const

export function TopBar({ query, onQuery, navOpen, onToggleNav, onAddLink, onAddGroup, yamlOpen, onToggleYaml, onSources, onAppearance, onStatus, menu }: Props) {
  const { undo, redo } = useLibrary.getState()
  const canUndo = useLibrary((s) => s.canUndo)
  const canRedo = useLibrary((s) => s.canRedo)
  const blocked = useBlocked()
  const readOnly = useLibrary((s) => s.readOnly) || blocked
  const roWhy = useReadOnlyWhy() // the locked reason when the library is locked (T4), else the read-only one
  const why = blocked ? BLOCKED : (roWhy ?? READ_ONLY)
  const folded = useFolded()
  const demo = useSources((s) => !s.sources.some((x) => x.id === s.activeId)) // as SaveStatus: no source, the demo chip
  const importWhy = useImportBlocked()
  const linkWhy = readOnly ? why : onAddLink ? null : NEED_GROUP
  return (
    <header className="top">
      <Tip id="navToggle">
        <button className="btn icon menu" aria-label="Show groups" aria-expanded={navOpen} aria-controls="nav" onClick={onToggleNav}>
          <Menu size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </Tip>
      <div className="brand">
        <LogoMark />
        <span>Linkr</span>
      </div>
      <label className="search" data-tour="search">
        <Search size={16} strokeWidth={1.5} aria-hidden />
        <span className="sr-only">Search</span>
        <Tip id="search">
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
        </Tip>
        <kbd aria-hidden>/</kbd>
      </label>
      <HelpLink topic="search-operators" tour="help" />
      {/* Four quiet groups split by hairlines: history | create | view | settings */}
      <div className="tools">
        {!folded.has('history') && (
          <div className="tg" role="group" aria-label="History">
            <Tip id="undo" label={canUndo ? undefined : 'Nothing to undo'}>
              <button className="btn icon" onClick={canUndo ? undo : undefined} aria-disabled={!canUndo || undefined} aria-label="Undo">
                <Undo2 {...I} />
              </button>
            </Tip>
            <Tip id="redo" label={canRedo ? undefined : 'Nothing to redo'}>
              <button className="btn icon" onClick={canRedo ? redo : undefined} aria-disabled={!canRedo || undefined} aria-label="Redo">
                <Redo2 {...I} />
              </button>
            </Tip>
          </div>
        )}
        <div className="tg" role="group" aria-label="Create" data-tour="add">
          <Tip id="addLink" label={linkWhy ?? undefined}>
            <button className="btn" onClick={linkWhy ? undefined : onAddLink} aria-disabled={!!linkWhy || undefined} aria-label="Add link">
              <Plus {...I} />
              <span className="lbl">Link</span>
            </button>
          </Tip>
          <MenuButton
            label="More ways to add"
            title={TIPS.addMore.label}
            icon={<ChevronDown size={14} strokeWidth={1.5} aria-hidden />}
            items={[
              { label: 'Add link…', title: linkWhy ?? TIPS.addLink.label, onSelect: () => onAddLink?.(), disabled: !!linkWhy },
              { label: 'Add group…', title: readOnly ? why : TIPS.addGroup.label, onSelect: onAddGroup, disabled: readOnly },
              {
                label: 'Import bookmarks…',
                title: importWhy ?? 'Bring in a browser bookmarks HTML file, or a Linkr YAML or JSON file',
                onSelect: menu.onImport,
                disabled: !!importWhy,
              },
              { label: 'Save to Linkr bookmarklet…', title: 'Install the Save to Linkr button in your bookmarks bar to save any page in one click', onSelect: () => navigate('#/setup') },
            ]}
          />
          <Tip id="addGroup" label={readOnly ? why : undefined}>
            <button className="btn" onClick={readOnly ? undefined : onAddGroup} aria-disabled={readOnly || undefined} aria-label="Add group">
              <FolderPlus {...I} />
              <span className="lbl">Group</span>
            </button>
          </Tip>
        </div>
        {!(folded.has('yaml') && folded.has('density') && folded.has('appearance')) && (
          <div className="tg" role="group" aria-label="View">
            {!folded.has('yaml') && (
              <Tip id="yaml" label={yamlOpen ? 'Close the YAML editor' : undefined}>
                <button className="btn" onClick={onToggleYaml} aria-pressed={yamlOpen} data-tour="yaml" aria-label="YAML">
                  <Code {...I} />
                  <span className="lbl">YAML</span>
                </button>
              </Tip>
            )}
            {!folded.has('density') && <DensityControl readOnly={readOnly} />}
            {!folded.has('appearance') && (
              <Tip id="appearance">
                <button className="btn" onClick={onAppearance} data-tour="appearance" aria-label="Appearance">
                  <Palette {...I} />
                  <span className="lbl">Appearance</span>
                </button>
              </Tip>
            )}
          </div>
        )}
        <div className="tg" role="group" aria-label="Settings">
          <LibraryMenu {...menu} />
          {!folded.has('sources') && (
            <Tip id="sources">
              <button className="btn" onClick={onSources} aria-label="Sources">
                <Database {...I} />
                <span className="lbl">Sources</span>
              </button>
            </Tip>
          )}
          <Tip id="settings">
            <button className="btn icon" onClick={() => useUi.getState().openDialog('settings')} aria-label="Settings">
              <Settings {...I} />
            </button>
          </Tip>
          {[...folded].some((f) => f !== 'demo' || demo) && (
            <TopMore
              folded={folded}
              readOnly={readOnly}
              undo={{ run: undo, off: !canUndo }}
              redo={{ run: redo, off: !canRedo }}
              yamlOpen={yamlOpen}
              onToggleYaml={onToggleYaml}
              onAppearance={onAppearance}
              onSources={onSources}
              demo={demo}
            />
          )}
        </div>
      </div>
      <SaveStatus onClick={onStatus} demoFolded={folded.has('demo')} />
    </header>
  )
}
