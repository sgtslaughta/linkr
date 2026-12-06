import { useState, type DragEvent } from 'react'
import { create } from 'zustand'
import { applyImport, importSourceTag, planImport, type ImportSummary } from '../import/apply'
import { acceptsDrop, dropFile, readDrop, type DropItem } from '../import/drop'
import type { ImportResult } from '../import/types'
import { findGroup } from '../model/tree'
import type { Id } from '../model/types'
import { useLibrary } from '../store/library'
import { MAX_IMPORT_BYTES, TOO_BIG } from './importPreview'
import { toast } from './kit/toast'
import { plural } from './trashFormat'

export const DROP_READ_ONLY = 'This file is read-only.'
type DroppedFile = { name: string; text: string; groupId: Id }

/** The hint for the drop target under the pointer, and a dropped file waiting for the Import dialog. */
export const useDropState = create<{ hint: string; file: DroppedFile | null }>(() => ({ hint: '', file: null }))

export const openDroppedFile = (f: { name: string; text: string }, groupId: Id) => useDropState.setState({ file: { ...f, groupId } })
const setHint = (hint: string) => useDropState.setState({ hint })
const nameOf = (id: Id) => findGroup(useLibrary.getState().collection, id)?.name ?? ''

/** Add dropped or pasted urls to a group: one edit, one Undo. Titles default to the url. */
export function addUrls(groupId: Id, items: DropItem[]) {
  const { readOnly, collection } = useLibrary.getState()
  if (readOnly) return toast(DROP_READ_ONLY)
  const name = nameOf(groupId)
  if (!name) return
  const source = importSourceTag('drop', new Date())
  const r: ImportResult = { root: { name: '', links: items.map((i) => ({ url: i.url, title: i.title || i.url, source })), groups: [] }, skipped: [], format: 'html' }
  const target = { kind: 'group', groupId } as const
  let s: ImportSummary = planImport(collection, r, target, 'skip')
  if (s.added) useLibrary.getState().edit((c) => void (s = applyImport(c, r, target, 'skip')))
  const msg = `Added ${plural(s.added, 'link')} to ${name}${s.skipped ? ` · ${s.skipped.toLocaleString()} already saved` : ''}`
  toast(msg, s.added ? { label: 'Undo', run: () => useLibrary.getState().undo() } : undefined)
}

/** Make an element take external url/file drops for `groupId`. dnd-kit's pointer drags never fire these. */
export function useExternalDrop(groupId: Id | null, onFile: (f: { name: string; text: string }, groupId: Id) => void) {
  const [isOver, setOver] = useState(false)
  const readOnly = useLibrary((s) => s.readOnly)
  const leave = () => (setOver(false), setHint(''))
  const handlers = {
    onDragOver(e: DragEvent) {
      if (!groupId || !acceptsDrop(e.dataTransfer.types)) return
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = 'copy'
      if (isOver) return
      setOver(true)
      setHint(readOnly ? DROP_READ_ONLY : `Drop to add to ${nameOf(groupId)}`)
    },
    onDragLeave(e: DragEvent) {
      if (isOver && !(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) leave()
    },
    onDrop(e: DragEvent) {
      if (!groupId || !acceptsDrop(e.dataTransfer.types)) return
      e.preventDefault()
      e.stopPropagation()
      leave()
      if (readOnly) return toast(DROP_READ_ONLY)
      const big = dropFile(e.dataTransfer.files)
      if (big && big.size > MAX_IMPORT_BYTES) return toast(TOO_BIG)
      readDrop(e.dataTransfer).then(
        (p) => {
          if (p?.kind === 'file') onFile(p, groupId)
          else if (p) addUrls(groupId, p.items)
          else toast('Nothing to add. Drop a link, or a bookmarks .html, .yaml or .json file.')
        },
        () => toast('Could not read that file. Try again, or choose another.'),
      )
    },
  }
  return { isOver: isOver && !readOnly, handlers }
}
