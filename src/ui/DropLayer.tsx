import { useEffect } from 'react'
import { acceptsDrop, readPaste } from '../import/drop'
import type { Id } from '../model/types'
import { ImportDialog } from './ImportDialog'
import { isTextTarget } from './dom'
import { toast } from './kit/toast'
import { addUrls, useDropState } from './useExternalDrop'

/**
 * Window-level side of external drops: the drop hint, the Import dialog for dropped files,
 * Ctrl/⌘+V to add urls to `groupId` (the keyboard way to drop), and a guard so a missed drop
 * never navigates away from the app.
 */
export function DropLayer({ groupId }: { groupId: Id | null }) {
  const { hint, file } = useDropState()

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isTextTarget(e.target) || document.querySelector('[aria-modal="true"]')) return
      const p = readPaste(e.clipboardData?.getData('text') ?? '')
      if (p?.kind !== 'urls') return
      e.preventDefault()
      if (!groupId) return toast('Open a group to paste links into it.')
      addUrls(groupId, p.items, p.truncated)
    }
    const guard = (e: DragEvent) => {
      const dt = e.dataTransfer
      if (e.defaultPrevented || !dt || !acceptsDrop(dt.types)) return
      // Fields may take dropped text; a dropped file must never replace the app, except in CodeMirror.
      const own = dt.types.includes('Files') ? e.target instanceof Element && !!e.target.closest('.cm-editor') : isTextTarget(e.target)
      if (!own) {
        e.preventDefault()
        if (e.type === 'dragover') dt.dropEffect = 'none'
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
