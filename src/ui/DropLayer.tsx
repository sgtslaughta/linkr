import { useEffect } from 'react'
import { acceptsDrop, readPaste } from '../import/drop'
import type { Id } from '../model/types'
import { ImportDialog } from './ImportDialog'
import { addUrls, useDropState } from './useExternalDrop'

/** Text fields, CodeMirror (contenteditable) and anything else that takes its own paste. */
const editable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || !!t.closest('input, textarea, select, [contenteditable], .cm-editor'))

/**
 * Window-level side of external drops: the drop hint, the Import dialog for dropped files,
 * Ctrl/⌘+V to add urls to `groupId` (the keyboard way to drop), and a guard so a missed drop
 * never navigates away from the app.
 */
export function DropLayer({ groupId }: { groupId: Id | null }) {
  const { hint, file } = useDropState()

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (!groupId || editable(e.target) || document.querySelector('[aria-modal="true"]')) return
      const p = readPaste(e.clipboardData?.getData('text') ?? '')
      if (p?.kind !== 'urls') return
      e.preventDefault()
      addUrls(groupId, p.items)
    }
    const guard = (e: DragEvent) => {
      if (!e.defaultPrevented && e.dataTransfer && acceptsDrop(e.dataTransfer.types) && !editable(e.target)) {
        e.preventDefault()
        if (e.type === 'dragover') e.dataTransfer.dropEffect = 'none'
      }
    }
    window.addEventListener('paste', onPaste)
    window.addEventListener('dragover', guard)
    window.addEventListener('drop', guard)
    return () => {
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('dragover', guard)
      window.removeEventListener('drop', guard)
    }
  }, [groupId])

  return (
    <>
      <p className={`drop-hint${hint ? ' on' : ''}`} role="status" aria-live="polite">
        {hint}
      </p>
      {file && (
        <ImportDialog open initialFile={file} targetGroupId={file.groupId} onClose={() => useDropState.setState({ file: null })} />
      )}
    </>
  )
}
