import { get, update } from 'idb-keyval'
import { StorageError, type StorageAdapter } from './types'

export function idbAdapter(sourceId: string): StorageAdapter {
  const key = `doc:${sourceId}`
  return {
    label: 'Browser storage',
    canWrite: true,
    async load() {
      const rec = await get<{ text: string; version: string }>(key)
      if (!rec) throw new StorageError('not-found', 'Nothing stored yet')
      return { text: rec.text, version: rec.version }
    },
    async save(text, baseVersion) {
      let version = ''
      await update<{ text: string; version: string } | undefined>(key, (rec) => {
        if ((rec?.version ?? null) !== baseVersion) {
          throw new StorageError('conflict', 'Stored copy changed')
        }
        version = String(Number(rec?.version ?? 0) + 1)
        return { text, version }
      })
      return { version }
    },
  }
}

export function urlAdapter(url: string): StorageAdapter {
  return {
    label: url,
    canWrite: false,
    async load() {
      let res: Response
      try {
        res = await fetch(url)
      } catch {
        throw new StorageError('network', 'Network error')
      }
      if (res.status === 404) throw new StorageError('not-found', 'Not found')
      if (res.status === 401 || res.status === 403) throw new StorageError('auth', 'Access denied')
      if (!res.ok) throw new StorageError('network', `HTTP ${res.status}`)
      return { text: await res.text(), version: null }
    },
    async save() {
      throw new StorageError('readonly', 'URL sources are read-only')
    },
  }
}

export function fileAdapter(handle: FileSystemFileHandle | null): StorageAdapter {
  return {
    label: handle?.name ?? 'Local file',
    canWrite: true,
    async load() {
      if (!handle) throw new StorageError('unsupported', 'Use the file picker')
      const file = await handle.getFile()
      return { text: await file.text(), version: null }
    },
    async save(text) {
      if (handle) {
        const w = await handle.createWritable()
        await w.write(text)
        await w.close()
      } else {
        const href = URL.createObjectURL(new Blob([text], { type: 'text/yaml' }))
        const a = document.createElement('a')
        a.href = href
        a.download = 'linkr.yaml'
        a.click()
        URL.revokeObjectURL(href)
      }
      return { version: null }
    },
  }
}
