import { useRef } from 'react'
import { FolderOpen } from 'lucide-react'
import { openFileCopy } from '../../storage/connect'
import { supportsFileAccess } from '../../storage/file'
import { MAX_IMPORT_BYTES, TOO_BIG } from '../importPreview'
import { toast } from '../kit/toast'
import { showYamlPicker } from '../sources/pickFile'
import { Tooltip } from '../tooltip/Tooltip'

export const COPY_NOTE = "Opened a copy in this browser; the original file isn't changed. Export to save a file."

/** "Open an existing linkr.yaml…": File System Access handle (saves back) or a browser copy; closes Welcome on success. */
export function OpenExisting({ busy, onBusy, onError, onOpened }: { busy: boolean; onBusy(b: boolean): void; onError(m: string): void; onOpened(): void }) {
  const btn = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)

  const open = async (name: string, text: string, size: number, handle?: Parameters<typeof openFileCopy>[2]) => {
    onError('')
    if (size > MAX_IMPORT_BYTES) {
      onError(TOO_BIG)
      return btn.current?.focus()
    }
    onBusy(true)
    try {
      await openFileCopy(name, text, handle)
      if (!handle) toast(COPY_NOTE)
      onOpened()
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Could not open that file. Try again, or choose another.')
      onBusy(false)
      btn.current?.focus()
    }
  }

  const click = async () => {
    if (!supportsFileAccess()) return input.current?.click()
    onError('')
    try {
      const h = await showYamlPicker('showOpenFilePicker', false)
      if (!h) return
      const f = await h.getFile()
      await open(h.name, await f.text(), f.size, h)
    } catch {
      onError('Could not use that file. Try again, or choose another.')
      btn.current?.focus()
    }
  }

  return (
    <div className="welcome-open">
      <Tooltip label="Open a linkr.yaml from this computer">
        <button ref={btn} type="button" className="btn" disabled={busy} onClick={() => void click()}>
          <FolderOpen size={16} strokeWidth={1.5} aria-hidden />
          Open an existing linkr.yaml…
        </button>
      </Tooltip>
      <input
        ref={input}
        type="file"
        accept=".yaml,.yml"
        hidden
        aria-label="linkr.yaml file"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void f.text().then((t) => open(f.name, t, f.size))
        }}
      />
    </div>
  )
}
