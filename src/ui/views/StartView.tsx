import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react'
import { ChevronDown, ExternalLink } from 'lucide-react'
import type { Collection, Group, Id, Link, Settings } from '../../model/types'
import { collectLinks, findGroup } from '../../model/tree'
import { isSafeUrl } from '../../model/url'
import { useLayout } from '../../theme/useTheme'
import { useLibrary } from '../../store/library'
import { openLink } from '../openLink'
import { toast } from '../kit/toast'
import { useOpenTabs } from '../PopupGuide'
import { LinkGlyph } from '../slots/LinkGlyph'
import type { RowMenuAt } from './rowPointer'

/** Links shown per column before "Show n more". */
const SHOWN = 12
const UNSAFE = 'Linkr only opens http, https, ftp, mailto and file links'

interface Col {
  key: string
  name: string
  /** the group this heading selects; none for Pinned */
  id?: Id
  links: Link[]
}

/** Columns for the view: Pinned + a column per top-level group, or In {group} + a column per subgroup. */
function columnsOf(c: Collection, groupId: Id | null): Col[] {
  const g = groupId ? findGroup(c, groupId) : undefined
  const sub = (x: Group): Col => ({ key: x.id, id: x.id, name: x.name, links: collectLinks(x, true) })
  if (g) return [{ key: `in:${g.id}`, id: g.id, name: `In ${g.name}`, links: collectLinks(g, false) }, ...g.groups.map(sub)]
  const pinned = collectAll(c.groups).filter((l) => l.pinned)
  return [...(pinned.length ? [{ key: 'pinned', name: 'Pinned links', links: pinned }] : []), ...c.groups.map(sub)]
}

const collectAll = (gs: Group[]): Link[] => gs.flatMap((g) => collectLinks(g, true))

interface Props {
  collection: Collection
  groupId: Id | null
  settings: Settings
  /** the link j/k chose: marked, scrolled into view */
  selectedId?: Id | null
  /** a heading was chosen; defaults to selecting the group in the library */
  onSelectGroup?: (id: Id) => void
  /** right click on a link: the row menu */
  onMenu?: RowMenuAt
}

/** Start page: one column of links per group, a launchpad. Click opens in a new tab. */
export function StartView({ collection, groupId, settings, selectedId = null, onSelectGroup, onMenu }: Props) {
  const cols = useMemo(() => columnsOf(collection, groupId), [collection, groupId])
  const layout = useLayout()
  const [more, setMore] = useState<Set<string>>(new Set())
  const [shut, setShut] = useState<Set<string>>(new Set())
  const [, guide, openList] = useOpenTabs([], settings.openTabsConfirmAbove)
  useEffect(() => {
    if (selectedId) document.querySelector('.start [aria-current=true]')?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedId])
  const flip = (set: Set<string>, key: string) => {
    const n = new Set(set)
    if (!n.delete(key)) n.add(key)
    return n
  }
  const pick = onSelectGroup ?? ((id: Id) => useLibrary.getState().select({ groupId: id, linkId: null }))
  const template = layout.columns === 'auto' ? 'repeat(auto-fill, minmax(220px, 1fr))' : `repeat(${layout.columns}, minmax(0, 1fr))`
  return (
    <div className="start" style={{ '--start-cols': template } as CSSProperties}>
      {cols.map((c) => {
        // a selected link beyond the first 12 keeps its column open
        const open = more.has(c.key) || c.links.findIndex((l) => l.id === selectedId) >= SHOWN
        const hidden = open ? 0 : Math.max(0, c.links.length - SHOWN)
        return (
          <Column key={c.key} col={c} selectedId={selectedId} shut={shut.has(c.key)} hidden={hidden} open={open}
            onPick={c.id ? () => pick(c.id as Id) : undefined}
            onMore={() => setMore(flip(more, c.key))} onShut={() => setShut(flip(shut, c.key))}
            onOpenAll={() => openList(c.links.map((l) => l.url))} onMenu={onMenu} />
        )
      })}
      {guide}
    </div>
  )
}

interface ColProps {
  col: Col
  selectedId: Id | null
  shut: boolean
  hidden: number
  open: boolean
  onPick?: () => void
  onMore(): void
  onShut(): void
  onOpenAll(): void
  onMenu?: RowMenuAt
}

function Column({ col, selectedId, shut, hidden, open, onPick, onMore, onShut, onOpenAll, onMenu }: ColProps) {
  const hid = useId()
  const lid = useId()
  const shown = open ? col.links : col.links.slice(0, SHOWN)
  const safe = col.links.filter((l) => isSafeUrl(l.url)).length
  return (
    <section className="start-col" aria-labelledby={hid} data-shut={shut || undefined}>
      <div className="start-h">
        <button type="button" className="start-fold" aria-expanded={!shut} aria-controls={lid} aria-label={`${shut ? 'Expand' : 'Collapse'} ${col.name}`} onClick={onShut}>
          <ChevronDown size={16} aria-hidden />
        </button>
        <h2 id={hid}>
          {onPick ? <button type="button" className="start-pick" onClick={onPick} title={`Show ${col.name}`}>{col.name}</button> : col.name}
        </h2>
        <span className="start-n">{col.links.length}</span>
        <button type="button" className="start-all" onClick={onOpenAll} disabled={!safe} aria-label={`Open all ${safe} in ${col.name}`} title={`Open all ${safe} links in new tabs`}>
          <ExternalLink size={14} aria-hidden />
        </button>
      </div>
      <div id={lid} className="start-body">
        {shown.length === 0 && <p className="start-empty">No links</p>}
        <ul>
          {shown.map((l) => (
            <li key={l.id}>
              {isSafeUrl(l.url) ? (
                <a
                  className="start-link"
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={l.url}
                  aria-current={l.id === selectedId ? 'true' : undefined}
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return
                    e.preventDefault()
                    openLink(l.url)
                  }}
                  onContextMenu={onMenu && ((e) => (e.preventDefault(), e.stopPropagation(), onMenu(l, e.clientX, e.clientY)))}
                >
                  <LinkGlyph link={l} size={18} />
                  <span className="start-t">{l.title}</span>
                </a>
              ) : (
                <a
                  className="start-link start-bad"
                  role="link"
                  tabIndex={0}
                  aria-disabled="true"
                  title={UNSAFE}
                  aria-current={l.id === selectedId ? 'true' : undefined}
                  onClick={() => toast(UNSAFE)}
                  onKeyDown={(e) => e.key === 'Enter' && toast(UNSAFE)}
                  onContextMenu={onMenu && ((e) => (e.preventDefault(), e.stopPropagation(), onMenu(l, e.clientX, e.clientY)))}
                >
                  <LinkGlyph link={l} size={18} />
                  <span className="start-t">{l.title}</span>
                </a>
              )}
            </li>
          ))}
        </ul>
        {(hidden > 0 || (open && col.links.length > SHOWN)) && (
          <button type="button" className="start-more" onClick={onMore}>
            {hidden > 0 ? `Show ${hidden} more` : 'Show fewer'}
          </button>
        )}
      </div>
    </section>
  )
}
