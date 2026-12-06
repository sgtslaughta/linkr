import type { Id, Link } from '../../model/types'
import { isSafeUrl } from '../../model/url'
import { ContextMenu } from '../kit/ContextMenu'
import type { MenuItem } from '../kit/Menu'
import { toast } from '../kit/toast'
import { openLink } from '../openLink'
import { formatCombo, isMac, resolveShortcuts, type Action } from '../../keys/keymap'
import { useLibrary } from '../../store/library'

/** What a row menu can change; undefined when read-only. */
export interface RowActions {
  edit(id: Id): void
  pin(id: Id): void
  trash(id: Id): void
}

interface Props {
  link: Link
  x: number
  y: number
  actions?: RowActions
  /** the Move to entry point; undefined when read-only */
  onMove?: (id: Id) => void
  onClose(refocus: boolean): void
}

const copy = (url: string) =>
  navigator.clipboard ? navigator.clipboard.writeText(url).then(() => toast('URL copied'), () => toast('Couldn’t copy.')) : toast('Couldn’t copy.')

/** The row's context menu (right click, long press, the Menu key or Shift+F10): open, copy, then the edits. */
export function RowMenu({ link: l, x, y, actions, onMove, onClose }: Props) {
  const safe = isSafeUrl(l.url)
  const blocked = safe ? undefined : 'This URL scheme never opens'
  // the keymap's current keys (rebindable), as the platform writes them; '' when unbound
  const map = resolveShortcuts(useLibrary((s) => s.collection.settings.shortcuts) ?? {})
  const key = (a: Action) => (map[a].trim() ? formatCombo(map[a], isMac()) : undefined)
  const items: MenuItem[] = [
    { label: 'Open', title: blocked ?? 'Open in a new tab', shortcut: key('open'), disabled: !safe, onSelect: () => openLink(l.url) },
    { label: 'Open in new window', title: blocked ?? 'Open in a new browser window', disabled: !safe, onSelect: () => openLink(l.url, 'window') },
    { label: 'Copy URL', title: l.url, onSelect: () => void copy(l.url) },
  ]
  if (actions) {
    items.push({ label: 'Edit…', title: 'Edit this link', shortcut: key('edit'), sep: true, onSelect: () => actions.edit(l.id) })
    if (onMove) items.push({ label: 'Move to…', title: 'Move to another group', shortcut: 'M', onSelect: () => onMove(l.id) })
    items.push(
      { label: l.pinned ? 'Unpin' : 'Pin', title: l.pinned ? 'Remove from Pinned' : 'Show in Pinned', onSelect: () => actions.pin(l.id) },
      { label: 'Delete', title: 'Move to Trash; Undo brings it back', shortcut: key('trash'), sep: true, onSelect: () => actions.trash(l.id) },
    )
  }
  return <ContextMenu label={l.title} items={items} x={x} y={y} onClose={onClose} />
}
