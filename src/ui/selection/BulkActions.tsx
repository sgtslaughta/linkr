import { useMemo, type ComponentType } from 'react'
import { Copy, ExternalLink, FileText, FolderInput, MoreHorizontal, Pin, PinOff, Tag, Trash2 } from 'lucide-react'
import { isSafeUrl } from '../../model/url'
import { useLibrary } from '../../store/library'
import { MenuButton } from '../kit/Menu'
import { toast } from '../kit/toast'
import { openFillMissing } from '../FillMissingDialog'
import { readOnlyWhy } from '../useExternalDrop'
import { LOCKED, useLocked } from '../readOnly'
import { bulk, linksOf, mostlyPinned, useBulkDialog } from './bulk'
import { useSelection } from './store'
import { formatCount } from '../../text/count'
import { Tooltip } from '../tooltip/Tooltip'

type Act = { label: string; title: string; Icon: ComponentType<{ size: number; strokeWidth: number; 'aria-hidden': boolean }>; run(): void; edit?: boolean; name?: string; cls?: string }

/**
 * The bulk actions on the selected links: Tags…, Move to…, Pin, Open, Trash, and More… (Copy URLs), in the
 * full bar and in the detail pane (`panel`). On a read-only library the edits stay visible but disabled,
 * and a click says why.
 */
export function BulkActions({ openList, panel = false }: { openList(urls: string[]): void; panel?: boolean }) {
  const ids = useSelection((s) => s.ids)
  const c = useLibrary((s) => s.collection)
  const locked = useLocked()
  const why = useLibrary((s) => s.readOnly) ? (locked ? LOCKED : readOnlyWhy()) : null
  const links = useMemo(() => linksOf(c, ids), [c, ids])
  const n = links.length
  const unpin = mostlyPinned(links)
  const safe = links.map((l) => l.url).filter(isSafeUrl) // what Open opens: openList drops the rest
  const dialog = (open: 'tags' | 'move') => () => useBulkDialog.setState({ open })
  const acts: Act[] = [
    { label: 'Tags…', Icon: Tag, title: 'Add or remove tags across the selected links', run: dialog('tags'), edit: true },
    { label: 'Move to…', Icon: FolderInput, title: 'Move the selected links to another group', run: dialog('move'), edit: true },
    { label: `${unpin ? 'Unpin' : 'Pin'} ${formatCount(n)}`, Icon: unpin ? PinOff : Pin, title: unpin ? 'Most are pinned: remove them all from Pinned' : 'Show them all in Pinned', run: () => bulk.pin(ids, !unpin), edit: true },
    { label: `Open ${formatCount(safe.length)}`, Icon: ExternalLink, title: `Open the ${formatCount(safe.length)} selected links${safe.length < n ? ' with safe URLs' : ''} in new tabs`, run: () => openList(safe) },
    { label: 'Trash', name: 'Move to Trash', Icon: Trash2, title: 'Move them to Trash for 30 days (Undo brings them back)', run: () => bulk.trash(ids), edit: true, cls: ' danger-o' },
  ]
  const more: Act[] = [
    { label: 'Copy URLs', Icon: Copy, title: 'Copy their URLs, one per line', run: () => bulk.copy(ids) },
    { label: 'Fill in missing titles & descriptions…', Icon: FileText, title: 'Look up the title and description of the selected links that lack them', run: () => openFillMissing([...ids]), edit: true },
  ]
  const off = (a: Act) => !!(a.edit && why)
  const run = (a: Act) => (off(a) ? () => toast(why!) : a.run)
  return (
    <div className={`bulk-acts${panel ? ' bulk-panel' : ''}`}>
      {acts.map((a) => (
        <Tooltip label={off(a) ? why! : a.title} key={a.label}>
          <button
           
            type="button"
            className={`btn${a.cls ?? ''}`}
            aria-label={a.name}
            aria-disabled={off(a) || undefined}
            onClick={run(a)}
          >
            <a.Icon size={16} strokeWidth={1.5} aria-hidden />
            {a.label}
          </button>
        </Tooltip>
      ))}
      <MenuButton
        label="More…"
        title="More actions on the selected links"
        lead={<MoreHorizontal size={16} strokeWidth={1.5} aria-hidden />}
        items={more.map((a) => ({ label: a.label, title: off(a) ? why! : a.title, onSelect: run(a) }))}
      />
    </div>
  )
}
