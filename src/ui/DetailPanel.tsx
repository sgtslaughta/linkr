import { useState } from 'react'
import { Copy, ExternalLink, FolderInput, Pencil, Pin, PinOff, Trash2 } from 'lucide-react'
import type { Group, Id, Link, Settings } from '../model/types'
import { openLink } from './LinkList'
import { Markdown } from './Markdown'
import { ShortName } from './slots/ShortName'
import { TagDisplay } from './slots/TagDisplay'
import { StatsCard } from './stats/StatsCard'
import { useSlots } from '../theme/useTheme'
import { useLibrary } from '../store/library'
import { READ_ONLY } from './TopBar'
import { Tooltip } from './tooltip/Tooltip'
import { gate } from './kit/gate'
import { Tip } from './tooltip/Tip'

const day = (iso: string) => iso.slice(0, 10)

interface Props {
  link?: Link
  group?: string
  /** The group the list shows; undefined (search, tag, smart collection, library root) → library stats (R5). */
  scope?: Group
  settings: Settings
  /** Show a link from the stats card (selects it in its group). */
  onPickLink?: (linkId: Id, groupId: Id) => void
  /** Run a search from the stats card (the Pinned figure). */
  onSearch?: (query: string) => void
  onEditLink(): void
  onMoveLink(): void
  onTogglePin(): void
  onTrashLink(): void
}

export function DetailPanel({ link, group, scope, settings, onPickLink, onSearch, onEditLink, onMoveLink, onTogglePin, onTrashLink }: Props) {
  const [copied, setCopied] = useState(false)
  const readOnly = useLibrary((s) => s.readOnly)
  const stats = useSlots().detailPlot === 'stats'
  if (!link) {
    return (
      <aside className="detail" data-tour="detail" aria-label="Link detail">
        <div className="d-head">
          <span className="cap">No link selected</span>
        </div>
        <p className="hint d-keys">
          <kbd>j</kbd> <kbd>k</kbd> move · <kbd>Enter</kbd> opens · <kbd>/</kbd> search
        </p>
        {stats && <StatsCard scope={scope} onPick={onPickLink} onSearch={onSearch} />}
      </aside>
    )
  }
  const copy = () => {
    navigator.clipboard?.writeText(link.url).then(() => setCopied(true), () => {})
  }
  return (
    <aside className="detail" data-tour="detail" aria-label="Link detail">
      {link.short && <div className="cat"><ShortName link={link} size="detail" /></div>}
      <h2>{link.title}</h2>
      <div className="u">{link.url}</div>
      <div className="acts">
        <Tip id="open">
          <button className="btn pri" onClick={() => openLink(link.url)}>
            <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
            Open
          </button>
        </Tip>
        <Tip id="edit" label={readOnly ? READ_ONLY : undefined}>
          <button className="btn" {...gate(readOnly, onEditLink)}>
            <Pencil size={16} strokeWidth={1.5} aria-hidden />
            Edit
          </button>
        </Tip>
        <Tip id="copyUrl">
          <button className="btn" onClick={copy} onBlur={() => setCopied(false)} aria-live="polite">
            <Copy size={16} strokeWidth={1.5} aria-hidden />
            {copied ? 'Copied' : 'Copy URL'}
          </button>
        </Tip>
        <Tooltip label={readOnly ? READ_ONLY : (link.pinned ? 'Remove from Pinned' : 'Show in Pinned')}>
          <button className="btn icon" {...gate(readOnly, onTogglePin)} aria-label={link.pinned ? 'Unpin' : 'Pin'} aria-pressed={!!link.pinned}>
            {link.pinned ? <PinOff size={16} strokeWidth={1.5} aria-hidden /> : <Pin size={16} strokeWidth={1.5} aria-hidden />}
          </button>
        </Tooltip>
        <Tip id="moveTo" label={readOnly ? READ_ONLY : undefined}>
          <button className="btn icon" {...gate(readOnly, onMoveLink)} aria-label="Move to…">
            <FolderInput size={16} strokeWidth={1.5} aria-hidden />
          </button>
        </Tip>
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
        {link.notes && (<><dt>Notes</dt><dd><Markdown text={link.notes} /></dd></>)}
        <dt>Added</dt><dd>{day(link.added)}</dd>
        <dt>Updated</dt><dd>{day(link.updated)}</dd>
      </dl>
      <div className="d-del">
        <Tip id="delete" label={readOnly ? READ_ONLY : undefined}>
          <button className="btn" {...gate(readOnly, onTrashLink)}>
            <Trash2 size={16} strokeWidth={1.5} aria-hidden />
            Move to Trash
          </button>
        </Tip>
        {!readOnly && <p>Moves to Trash for 30 days</p>}
      </div>
    </aside>
  )
}
