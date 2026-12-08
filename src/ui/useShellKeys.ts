import { useEffect } from 'react'
import type { Id, Link } from '../model/types'
import { useLibrary } from '../store/library'
import { useShortcuts } from '../keys/useShortcuts'
import { grantFileAccess, needsFileAccess, saveNow } from '../storage/sync'
import { toast } from './kit/toast'
import { readOnlyWhy } from './useExternalDrop'
import { isDragging } from './Dnd'
import { inTour, isTextTarget, listOrBody, navGroup } from './dom'
import { openLink } from './LinkList'
import { gridStep, gridsOf } from './views/gridStep'
import { bulk } from './selection/bulk'
import { useSelection } from './selection/store'
import { showDetails } from './sheetState'
import { undoKeepingFocus } from './undoFocus'

interface ShellKeys {
  /** The links the list shows, in order (in a lens: every copy, bucket by bucket). */
  links: Link[]
  /** Index of the active entry in `links`, when a link can show twice; else found by the selected id. */
  cursor?: number
  /** Select entry i; defaults to selecting its link id. */
  pick?: (i: number) => void
  /** The selected link, when the list shows it. */
  found?: Link
  readOnly: boolean
  /** Trash is shown: the list keys have no list to act on. */
  trashView: boolean
  /** Links open-in-tabs would open; 0 turns the key off. */
  openCount: number
  openHelp(): void
  /** Edit a focused nav group, else the selected link, else the open group. False when there is nothing. */
  editSelected(groupId: Id | null): void | boolean
  openGroupInTabs(): void
  askTrash(id: Id): void
  onMove(id: Id): void
  onEscape(): void
}

/** Save now, or ask for file access first. Call straight from a click or keydown: the prompt needs the user gesture. */
export function saveFromGesture() {
  // nothing can be saved: say why instead of failing quietly
  if (useLibrary.getState().readOnly) return void toast(readOnlyWhy())
  // The YAML editor applies its pending text on blur: flush it so the save includes it.
  const el = document.activeElement
  const inYaml = el instanceof HTMLElement && !!el.closest('.yaml')
  if (inYaml) el.blur()
  void (needsFileAccess() ? grantFileAccess() : saveNow())
  if (inYaml) el.focus() // keep typing where you were
}

/** Every rebindable action (through useShortcuts) plus the fixed keys: Esc, arrows in the list, m. */
export function useShellKeys(a: ShellKeys): void {
  const list = !a.trashView
  const step = (by: 1 | -1) => {
    const { selection, select } = useLibrary.getState()
    const i = a.cursor ?? a.links.findIndex((l) => l.id === selection.linkId)
    const next = by > 0 ? Math.min(i + 1, a.links.length - 1) : i < 0 ? 0 : Math.max(i - 1, 0)
    if (!a.links[next]) return
    if (a.pick) a.pick(next)
    else select({ linkId: a.links[next].id })
  }
  // Delete acts on a focused nav group, else the multi-selection (one step; read-only says why), else the
  // selected link, when the list (or nothing) has focus.
  const trash = (e: KeyboardEvent) => {
    if (!list) return false
    const { ids } = useSelection.getState()
    if (ids.size && !navGroup(e.target) && listOrBody(e.target)) return void bulk.trash(ids)
    if (a.readOnly) return false
    const id = navGroup(e.target) ?? (a.found && listOrBody(e.target) ? a.found.id : null)
    if (!id) return false
    a.askTrash(id)
  }

  useShortcuts({
    next: () => list && step(1),
    prev: () => list && step(-1),
    open: () => (list && a.found ? openLink(a.found.url) : false),
    openGroup: () => (list && a.openCount ? a.openGroupInTabs() : false),
    search: () => list && void document.getElementById('search')?.focus(),
    edit: (e) => !a.readOnly && list && a.editSelected(navGroup(e.target)),
    trash,
    help: a.openHelp,
    undo: undoKeepingFocus,
    redo: () => useLibrary.getState().redo(),
    save: saveFromGesture,
  })

  const { links, cursor, pick, found, readOnly, trashView, onMove, onEscape } = a
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || inTour(e.target)) return // a shortcut took it, or the tour card has the keys
      if (document.querySelector('[aria-modal="true"]') || isDragging()) return // a modal or a drag owns the keyboard
      if (e.key === 'Escape') onEscape()
      if (isTextTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey || trashView) return
      const inList = e.target instanceof HTMLElement && ['listbox', 'grid'].includes(e.target.getAttribute('role') ?? '')
      const { selection, select } = useLibrary.getState()
      const i = cursor ?? links.findIndex((l) => l.id === selection.linkId)
      let next = -1
      // Arrows in the list are fixed aliases of next/prev; in cards Left/Right step one and Up/Down a row
      // (by the columns on screen, row-major); m opens Move to.
      const tiles = inList && (e.target as HTMLElement).matches('.tiles, .tiles-lens')
      const vertical = e.key === 'ArrowDown' || e.key === 'ArrowUp'
      if (tiles && vertical) {
        const { sizes, cols } = gridsOf(e.target as HTMLElement)
        next = gridStep(sizes, cols, i, e.key === 'ArrowDown' ? 1 : -1)
      }
      else if (inList && (e.key === 'ArrowDown' || (tiles && e.key === 'ArrowRight'))) next = Math.min(i + 1, links.length - 1)
      else if (inList && (e.key === 'ArrowUp' || (tiles && e.key === 'ArrowLeft'))) next = i < 0 ? 0 : Math.max(i - 1, 0)
      // Home / End pick the first / last link in every view (they would only scroll it)
      else if (inList && (e.key === 'Home' || e.key === 'End')) next = e.key === 'Home' ? 0 : links.length - 1
      else if (e.key === 'i' && found) showDetails()
      else if (e.key === 'm' && !readOnly && (navGroup(e.target) || found)) onMove(navGroup(e.target) ?? found!.id)
      else return
      e.preventDefault()
      if (next >= 0 && links[next]) {
        if (pick) pick(next)
        else select({ linkId: links[next].id })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [links, cursor, pick, found, readOnly, trashView, onMove, onEscape])
}
