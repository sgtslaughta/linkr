import { get, set } from 'idb-keyval'
import { StorageError, type StorageAdapter } from './types'

type Mode = { mode: 'read' | 'readwrite' }
/** FileSystemFileHandle plus the permission methods TS's DOM lib doesn't declare yet. */
export interface FileHandle {
  name: string
  getFile(): Promise<File>
  createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }>
  queryPermission?(d: Mode): Promise<PermissionState>
  requestPermission?(d: Mode): Promise<PermissionState>
}

/** Chromium's File System Access API; elsewhere a file source downloads on save. */
export const supportsFileAccess = () => typeof window !== 'undefined' && 'showOpenFilePicker' in window
export const FILE_LABEL = () => (supportsFileAccess() ? 'Local file' : 'Download on save')

// Handles are structured-cloneable, so idb keeps them across reloads (permission is asked again).
export const setFileHandle = (sourceId: string, h: FileHandle) => set(`fh:${sourceId}`, h)
export const getFileHandle = (sourceId: string) => get<FileHandle>(`fh:${sourceId}`)

const versionOf = (f: File) => `${f.lastModified}:${f.size}`
// "save to" for both verbs: the library is already open behind the prompt (P2-022)
const blocked = (_verb: string, name: string) => new StorageError('permission', `Linkr needs your OK to save to ${name}. Choose Allow saving.`)
/** The write itself failed: Chromium writes a swap file beside the original, so the folder must be writable. */
const WRITE_FAILS = ['NotAllowedError', 'NoModificationAllowedError', 'InvalidStateError']
const unwritable = (name: string) => new StorageError('readonly', `Can't write to ${name}: check you can write to its folder`)
const allowed = async (h: FileHandle, mode: Mode['mode']) => !h.queryPermission || (await h.queryPermission({ mode })) === 'granted'

/** Browser errors from the handle → StorageError codes sync understands. */
async function guard<T>(h: FileHandle, verb: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (e) {
    if (e instanceof StorageError) throw e
    const name = e instanceof DOMException ? e.name : ''
    if (name === 'NotAllowedError' || name === 'SecurityError') throw blocked(verb, h.name)
    if (name === 'NotFoundError') throw new StorageError('not-found', `${h.name} was moved or deleted. Open it again.`)
    throw e
  }
}

/** Save `text` as linkr.yaml through the browser (its Save-As dialog, if the user turned that on). */
export function downloadYaml(text: string) {
  const href = URL.createObjectURL(new Blob([text], { type: 'text/yaml' }))
  const a = document.createElement('a')
  a.href = href
  a.download = 'linkr.yaml'
  a.click()
  URL.revokeObjectURL(href)
}

export function fileAdapter(sourceId: string): StorageAdapter {
  // kept in memory so requestPermission runs inside the user's gesture
  let cached: FileHandle | undefined
  const handle = async () => (cached ??= await getFileHandle(sourceId))
  const adapter: StorageAdapter = {
    label: FILE_LABEL(),
    canWrite: true,
    // without a handle every save is a download: only when the user asks
    autosave: supportsFileAccess(),
    async load() {
      const h = await handle()
      adapter.autosave = !!h
      if (!h) throw new StorageError('unsupported', 'Use the file picker')
      return guard(h, 'open', async () => {
        if (!(await allowed(h, 'read'))) throw blocked('open', h.name)
        const file = await h.getFile()
        return { text: await file.text(), version: versionOf(file) }
      })
    },
    async save(text, baseVersion) {
      const h = await handle()
      if (!h) {
        downloadYaml(text)
        return { version: null }
      }
      return guard(h, 'save to', async () => {
        if (!(await allowed(h, 'readwrite'))) throw blocked('save to', h.name)
        const now = await h.getFile()
        // changed on disk since we loaded it → let sync reload and 3-way merge
        if (baseVersion === null ? now.size > 0 : versionOf(now) !== baseVersion) {
          throw new StorageError('conflict', `${h.name} changed on disk`)
        }
        let w: Awaited<ReturnType<FileHandle['createWritable']>> | undefined
        try {
          w = await h.createWritable()
          await w.write(text)
          await w.close()
        } catch (e) {
          await w?.abort?.().catch(() => {}) // discard the swap file: the original stays as it was
          throw e instanceof DOMException && WRITE_FAILS.includes(e.name) ? unwritable(h.name) : e
        }
        return { version: versionOf(await h.getFile()) }
      })
    },
    /** Version on disk now (cheap: no read), or null when it can't be checked without asking the user. */
    async peek() {
      const h = await handle()
      if (!h || !(await allowed(h, 'read'))) return null
      try {
        return versionOf(await h.getFile())
      } catch (e) {
        if (e instanceof DOMException && e.name === 'NotFoundError') throw new StorageError('not-found', `Can't find ${h.name}: it may have moved`)
        throw e
      }
    },
    async requestAccess() {
      const h = await handle()
      if (!h) return false
      return !h.requestPermission || (await h.requestPermission({ mode: 'readwrite' })) === 'granted'
    },
  }
  return adapter
}
