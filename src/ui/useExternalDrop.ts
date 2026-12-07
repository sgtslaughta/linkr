import { useState, type DragEvent } from 'react'
import { create } from 'zustand'
import { applyImport, importSourceTag, planImport, type ImportSummary } from '../import/apply'
import { acceptsDrop, dropFile, MAX_DROP, readDrop, type DropItem } from '../import/drop'
import type { ImportResult } from '../import/types'
import { findGroup } from '../model/tree'
import type { Id } from '../model/types'
import { useLibrary } from '../store/library'
import { useSources } from '../storage/connect'
import { MAX_IMPORT_BYTES, TOO_BIG } from './importPreview'
import { toast } from './kit/toast'
import { plural } from './trashFormat'

export const SAMPLE_READ_ONLY = "The sample can't be changed. Choose Get started to add your own links."
export const LIBRARY_READ_ONLY = 'This library is read-only.'
/** Why nothing can be dropped or pasted here: the sample has no source behind it. */
export const readOnlyWhy = () => {
  const { sources, activeId } = useSources.getState()
  const src = sources.find((s) => s.id === activeId)
  return src?.readOnly ? `${src.name} was added read-only: Linkr can’t save to it.` : activeId ? LIBRARY_READ_ONLY : SAMPLE_READ_ONLY
}
type DroppedFile = { name: string; text: string; groupId: Id }

/** The hint for the drop target under the pointer, and a dropped file waiting for the Import dialog. */
export const useDropState = create<{ hint: string; file: DroppedFile | null }>(() => ({ hint: '', file: null }))

export const openDroppedFile = (f: { name: string; text: string }, groupId: Id) => useDropState.setState({ file: { ...f, groupId } })
const setHint = (hint: string) => useDropState.setState({ hint })
const nameOf = (id: Id) => findGroup(useLibrary.getState().collection, id)?.name ?? ''

/** Add dropped or pasted urls to a group: one edit, one Undo. Titles default to the url. */
export function addUrls(groupId: Id, items: DropItem[], truncated = false) {
  const { readOnly, collection } = useLibrary.getState()
  if (readOnly) return toast(readOnlyWhy())
  const name = nameOf(groupId)
  if (!name) return
  const source = importSourceTag('drop', new Date())
  const r: ImportResult = { root: { name: '', links: items.map((i) => ({ url: i.url, title: i.title || i.url, source })), groups: [] }, skipped: [], format: 'html' }
  const target = { kind: 'group', groupId } as const
  let s: ImportSummary = planImport(collection, r, target, 'skip')
  if (s.added) useLibrary.getState().edit((c) => void (s = applyImport(c, r, target, 'skip')))
  const msg = s.added
    ? `Added ${plural(s.added, 'link')} to ${name}${s.skipped ? ` · ${s.skipped.toLocaleString()} already saved` : ''}`
    : `Nothing added to ${name} · ${plural(s.skipped, 'link')} already saved`
  toast(msg + (truncated ? ` · first ${MAX_DROP} only` : ''), s.added ? { label: 'Undo', run: () => useLibrary.getState().undo() } : undefined)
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
      e.dataTransfer.dropEffect = readOnly ? 'none' : 'copy'
      if (isOver) return
      setOver(true)
      setHint(readOnly ? readOnlyWhy() : `Drop to add to ${nameOf(groupId)}`)
    },
    onDragLeave(e: DragEvent) {
      if (isOver && !(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) leave()
    },
    onDrop(e: DragEvent) {
      if (!groupId || !acceptsDrop(e.dataTransfer.types)) return
      e.preventDefault()
      e.stopPropagation()
      leave()
      if (readOnly) return toast(readOnlyWhy())
      const big = dropFile(e.dataTransfer.files)
      if (big && big.size > MAX_IMPORT_BYTES) return toast.error(TOO_BIG)
      readDrop(e.dataTransfer).then(
        (p) => {
          if (p?.kind === 'file') {
            if (p.many) toast(`Only ${p.name} was imported.`)
            onFile({ name: p.name, text: p.text }, groupId)
          } else if (p) addUrls(groupId, p.items, p.truncated)
          else toast('Nothing to add. Drop a link, or a bookmarks .html, .yaml or .json file.')
        },
        () => toast.error('Could not read that file. Try again, or choose another.'),
      )
    },
  }
  return { isOver: isOver && !readOnly, handlers }
}
