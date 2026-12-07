import type { Action } from '../keys/keymap'
import { sortedDeep } from '../model/sort'
import type { Collection, Group, Id } from '../model/types'
import { search } from '../search/engine'
import { isSafeUrl } from '../model/url'
import type { MenuItem } from './kit/Menu'
import { plural } from '../text/plural'

/** The current key for an action as the platform writes it; undefined when unbound. */
export type KeyHint = (a: Action) => string | undefined

/** Group menu actions; the edits are undefined when read-only. */
export interface GroupActions {
  openUrls(urls: string[]): void
  addLink?(id: Id): void
  newSubgroup?(id: Id): void
  edit?(id: Id): void
  move?(id: Id): void
  trash?(id: Id): void
  /** a top-level group (the empty Groups section offers it) */
  newGroup?(): void
}

type Open = (urls: string[]) => void

/** Every match of a search, safe URLs only: what its Open all opens. */
export const queryUrls = (c: Collection, q: string) => search(c, q, new Date()).hits.map((h) => h.link.url).filter(isSafeUrl)

const openAll = (urls: string[], openUrls: Open): MenuItem => ({
  label: 'Open all in tabs',
  title: urls.length ? `Open ${plural(urls.length, 'link')} in new tabs` : 'No links to open',
  disabled: !urls.length,
  onSelect: () => openUrls(urls),
})

/** A group row: open all (the whole branch), expand / collapse, then the edits. */
export function groupMenu(g: Group, o: { open?: boolean; setOpen?(open: boolean): void; key: KeyHint }, a: GroupActions): MenuItem[] {
  const urls = sortedDeep(g).map((l) => l.url).filter(isSafeUrl)
  const items = [openAll(urls, a.openUrls)]
  const { open, setOpen } = o
  if (open !== undefined && setOpen)
    items.push(open
      ? { label: 'Collapse', title: 'Hide its subgroups', shortcut: '←', onSelect: () => setOpen(false) }
      : { label: 'Expand', title: 'Show its subgroups', shortcut: '→', onSelect: () => setOpen(true) })
  const edits: [((id: Id) => void) | undefined, Omit<MenuItem, 'onSelect'>][] = [
    [a.addLink, { label: 'Add link here', title: 'Add a link to this group', sep: true }],
    [a.newSubgroup, { label: 'New subgroup…', title: 'Add a group inside this one' }],
    [a.edit, { label: 'Edit group…', title: 'Rename or restyle this group', shortcut: o.key('edit') }],
    [a.move, { label: 'Move group…', title: 'Move it into another group', shortcut: 'M' }],
    [a.trash, { label: 'Move group to Trash', title: 'Kept in Trash for 30 days; Undo brings it back', shortcut: o.key('trash'), sep: true }],
  ]
  for (const [run, item] of edits) if (run) items.push({ ...item, onSelect: () => run(g.id) })
  return items
}

/** A tag row: show its links, open them all. */
export function tagMenu(t: { tag: string; active: boolean; urls: string[]; show(): void; openUrls: Open }): MenuItem[] {
  return [
    { label: 'Show links with tag', title: t.active ? `Already showing links tagged ${t.tag}` : `Search tag:${t.tag}`, disabled: t.active, onSelect: t.show },
    openAll(t.urls, t.openUrls),
  ]
}

/** A smart collection row: run it, open what it finds, rename or delete (not when read-only). */
export function smartMenu(s: { urls: string[]; run(): void; openUrls: Open; rename?(): void; remove?(): void }): MenuItem[] {
  const items: MenuItem[] = [{ label: 'Open', title: 'Run this search', onSelect: s.run }, openAll(s.urls, s.openUrls)]
  if (s.rename) items.push({ label: 'Rename…', title: 'Give this smart collection a new name', sep: true, onSelect: s.rename })
  if (s.remove) items.push({ label: 'Delete', title: 'Remove it from the nav; your links stay as they are. Undo brings it back', onSelect: s.remove })
  return items
}

/** The Trash row: empty it (asks first); nothing when read-only. */
export function trashMenu(t: { count: number; empty?(): void }): MenuItem[] {
  if (!t.empty) return []
  return [{ label: 'Empty Trash…', title: t.count ? 'Delete everything in Trash for good' : 'Trash is already empty', disabled: !t.count, onSelect: t.empty }]
}
