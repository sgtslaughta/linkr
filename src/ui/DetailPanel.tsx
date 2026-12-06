import { useState } from 'react'
import { Copy, ExternalLink, FolderInput, Pencil, Pin, PinOff, Trash2 } from 'lucide-react'
import type { Link, Settings } from '../model/types'
import { openLink } from './LinkList'
import { ShortName } from './slots/ShortName'
import { TagDisplay } from './slots/TagDisplay'
import { PulsePlot } from './slots/PulsePlot'
import { useSlots } from '../theme/useTheme'
import { useLibrary } from '../store/library'
import { READ_ONLY } from './TopBar'

const day = (iso: string) => iso.slice(0, 10)

interface Props {
  link?: Link
  group?: string
  settings: Settings
  /** the list on screen, for the detail plot slot */
  list?: { title: string; links: Link[] }
  onEditLink(): void
  onMoveLink(): void
  onTogglePin(): void
  /** undefined when the list is not a group (search, tag) */
  onEditGroup?: () => void
  onMoveGroup?: () => void
  onTrashLink(): void
  onTrashGroup?: () => void
}

export function DetailPanel({ link, group, settings, list, onEditLink, onMoveLink, onTogglePin, onEditGroup, onMoveGroup, onTrashLink, onTrashGroup }: Props) {
  const [copied, setCopied] = useState(false)
  const readOnly = useLibrary((s) => s.readOnly)
  const noGroups = useLibrary((s) => s.collection.groups.length === 0)
  const plotSlot = useSlots().detailPlot
  const plot = plotSlot === 'pulse' && list && <PulsePlot links={list.links} title={list.title} />
  const why = readOnly ? 'Read-only library: editing is off.' : noGroups ? 'Add a group first, then add links to it.' : null
  if (!link) {
    return (
      <aside className="detail" aria-label="Link detail">
        {plot}
        <span className="cap">No link selected</span>
        <p className="hint">
          <kbd>j</kbd> <kbd>k</kbd> move · <kbd>Enter</kbd> opens · <kbd>/</kbd> search
        </p>
        {why && <p id="edit-hint" className="hint">{why}</p>}
        {onEditGroup && (
          <button className="btn" onClick={onEditGroup} disabled={readOnly} title={readOnly ? READ_ONLY : 'Rename or restyle the current group'}>
            <Pencil size={16} strokeWidth={1.5} aria-hidden />
            Edit group
          </button>
        )}
        {onMoveGroup && (
          <button className="btn" onClick={onMoveGroup} disabled={readOnly} title={readOnly ? READ_ONLY : 'Move the current group into another group or to the top level'}>
            <FolderInput size={16} strokeWidth={1.5} aria-hidden />
            Move group…
          </button>
        )}
        {onTrashGroup && (
          <button className="btn" onClick={onTrashGroup} disabled={readOnly} title={readOnly ? READ_ONLY : 'Move this group and its links to Trash for 30 days'}>
            <Trash2 size={16} strokeWidth={1.5} aria-hidden />
            Move group to Trash
          </button>
        )}
      </aside>
    )
  }
  const copy = () => {
    navigator.clipboard?.writeText(link.url).then(() => setCopied(true), () => {})
  }
  return (
    <aside className="detail" aria-label="Link detail">
      {plot}
      {link.short && <div className="cat"><ShortName link={link} size="detail" /></div>}
      <h2>{link.title}</h2>
      <div className="u">{link.url}</div>
      <div className="acts">
        <button className="btn pri" onClick={() => openLink(link.url)}>
          <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
          Open
        </button>
        <button className="btn icon" onClick={copy} onBlur={() => setCopied(false)} aria-label={copied ? 'URL copied' : 'Copy URL'} title="Copy URL">
          <Copy size={16} strokeWidth={1.5} aria-hidden />
        </button>
        <button className="btn icon" onClick={onTogglePin} disabled={readOnly} aria-label={link.pinned ? 'Unpin' : 'Pin'} aria-pressed={!!link.pinned} title={readOnly ? READ_ONLY : (link.pinned ? 'Remove from Pinned' : 'Show in Pinned')}>
          {link.pinned ? <PinOff size={16} strokeWidth={1.5} aria-hidden /> : <Pin size={16} strokeWidth={1.5} aria-hidden />}
        </button>
        <button className="btn icon" onClick={onEditLink} disabled={readOnly} aria-label="Edit link" title={readOnly ? READ_ONLY : 'Edit link'}>
          <Pencil size={16} strokeWidth={1.5} aria-hidden />
        </button>
        <button className="btn icon" onClick={onMoveLink} disabled={readOnly} aria-label="Move to…" title={readOnly ? READ_ONLY : 'Move to another group (m)'}>
          <FolderInput size={16} strokeWidth={1.5} aria-hidden />
        </button>
        <button className="btn icon" onClick={onTrashLink} disabled={readOnly} aria-label="Move to Trash" title={readOnly ? READ_ONLY : 'Move to Trash for 30 days (Delete)'}>
          <Trash2 size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      <dl>
        {link.short && (<><dt>Short</dt><dd><code>{link.short}</code></dd></>)}
        {link.type && (<><dt>Type</dt><dd>{link.type}</dd></>)}
        {!!link.tags?.length && (
          <>
            <dt>Tags</dt>
            <dd className="tags">{link.tags.map((t) => <TagDisplay key={t} tag={t} settings={settings} />)}</dd>
          </>
        )}
        {group && (<><dt>Group</dt><dd>{group}</dd></>)}
        {link.desc && (<><dt>Description</dt><dd>{link.desc}</dd></>)}
        {link.notes && (<><dt>Notes</dt><dd>{link.notes}</dd></>)}
        <dt>Added</dt><dd>{day(link.added)}</dd>
        <dt>Updated</dt><dd>{day(link.updated)}</dd>
      </dl>
    </aside>
  )
}
