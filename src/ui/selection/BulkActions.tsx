import { useMemo, type ComponentType } from 'react'
import { Copy, ExternalLink, FolderInput, MoreHorizontal, Pin, PinOff, Tag, Tags, Trash2 } from 'lucide-react'
import { isSafeUrl } from '../../model/url'
import { useLibrary } from '../../store/library'
import { MenuButton } from '../kit/Menu'
import { toast } from '../kit/toast'
import { readOnlyWhy } from '../useExternalDrop'
import { bulk, linksOf, mostlyPinned, useBulkDialog } from './bulk'
import { useSelection } from './store'

type Act = { label: string; title: string; Icon: ComponentType<{ size: number; strokeWidth: number; 'aria-hidden': boolean }>; run(): void; edit?: boolean; fold?: boolean; name?: string; cls?: string }

/**
 * The bulk actions on the selected links. In the bar, the less-used ones (Remove tag, Pin, Copy) fold into
 * More when it is narrow (CSS container query); `panel` (the detail pane) shows them all. On a read-only
 * library the edits stay visible but disabled, and a click says why.
 */
export function BulkActions({ openList, panel = false }: { openList(urls: string[]): void; panel?: boolean }) {
  const ids = useSelection((s) => s.ids)
  const c = useLibrary((s) => s.collection)
  const why = useLibrary((s) => s.readOnly) ? readOnlyWhy() : null
  const links = useMemo(() => linksOf(c, ids), [c, ids])
  const n = links.length
  const unpin = mostlyPinned(links)
  const safe = links.map((l) => l.url).filter(isSafeUrl) // what Open opens: openList drops the rest
  const dialog = (open: 'add' | 'remove' | 'move') => () => useBulkDialog.setState({ open })
  const acts: Act[] = [
    { label: 'Add tag…', Icon: Tag, title: 'Add a tag to every selected link', run: dialog('add'), edit: true },
    { label: 'Remove tag…', Icon: Tags, title: 'Remove a tag the selected links carry', run: dialog('remove'), edit: true, fold: true },
    { label: 'Move to…', Icon: FolderInput, title: 'Move the selected links to another group', run: dialog('move'), edit: true },
    { label: `${unpin ? 'Unpin' : 'Pin'} ${n}`, Icon: unpin ? PinOff : Pin, title: unpin ? 'Most are pinned: remove them all from Pinned' : 'Show them all in Pinned', run: () => bulk.pin(ids, !unpin), edit: true, fold: true },
    { label: `Open ${safe.length}`, Icon: ExternalLink, title: `Open the ${safe.length} selected links${safe.length < n ? ' with safe URLs' : ''} in new tabs`, run: () => openList(safe) },
    { label: 'Copy URLs', Icon: Copy, title: 'Copy their URLs, one per line', run: () => bulk.copy(ids), fold: true },
    { label: 'Trash', name: 'Move to Trash', Icon: Trash2, title: 'Move them to Trash for 30 days (Undo brings them back)', run: () => bulk.trash(ids), edit: true, cls: ' danger-o' },
  ]
  const off = (a: Act) => !!(a.edit && why)
  const run = (a: Act) => (off(a) ? () => toast(why!) : a.run)
  return (
    <div className={`bulk-acts${panel ? ' bulk-panel' : ''}`}>
      {acts.map((a) => (
        <button
          key={a.label}
          type="button"
          className={`btn${a.cls ?? ''}${a.fold && !panel ? ' bulk-fold' : ''}`}
          aria-label={a.name}
          aria-disabled={off(a) || undefined}
          title={off(a) ? why! : a.title}
          onClick={run(a)}
        >
          <a.Icon size={16} strokeWidth={1.5} aria-hidden />
          {a.label}
        </button>
      ))}
      {!panel && (
        <span className="bulk-more">
          <MenuButton
            label="More bulk actions"
            title="More actions on the selected links"
            icon={<MoreHorizontal size={16} strokeWidth={1.5} aria-hidden />}
            items={acts.filter((a) => a.fold).map((a) => ({ label: a.label, title: off(a) ? why! : a.title, onSelect: run(a) }))}
          />
        </span>
      )}
    </div>
  )
}
