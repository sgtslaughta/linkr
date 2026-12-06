import { afterEach, describe, expect, it, vi } from 'vitest'
import { fileAdapter, getFileHandle, setFileHandle, supportsFileAccess, type FileHandle } from './file'

// Real handles are structured-cloneable; fake ones (with functions) aren't, so idb keeps them by reference here.
const store = vi.hoisted(() => new Map<string, unknown>())
vi.mock('idb-keyval', () => ({
  get: async (k: string) => store.get(k),
  set: async (k: string, v: unknown) => void store.set(k, v),
  del: async (k: string) => void store.delete(k),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  store.clear()
})

function fakeHandle(text = 'a: 1', perm: PermissionState = 'granted') {
  const disk = { text, lastModified: 1000 }
  const h = {
    name: 'links.yaml',
    perm,
    disk,
    getFile: vi.fn(async () => ({ text: async () => disk.text, lastModified: disk.lastModified, size: disk.text.length }) as File),
    createWritable: vi.fn(async () => {
      let next = ''
      return {
        write: async (d: string) => void (next += d),
        close: async () => {
          disk.text = next
          disk.lastModified += 1
        },
      }
    }),
    queryPermission: vi.fn(async () => h.perm),
    requestPermission: vi.fn(async () => (h.perm = 'granted')),
  }
  return h
}
const asHandle = (h: ReturnType<typeof fakeHandle>) => h as unknown as FileHandle

describe('fileAdapter with a stored handle', () => {
  it('loads with lastModified+size as version and saves back to the same file', async () => {
    const h = fakeHandle()
    await setFileHandle('f1', asHandle(h))
    const a = fileAdapter('f1')
    const { text, version } = await a.load()
    expect(text).toBe('a: 1')
    const saved = await a.save('a: 2', version)
    expect(h.disk.text).toBe('a: 2')
    expect(saved.version).not.toBe(version)
    expect(h.queryPermission).toHaveBeenCalledWith({ mode: 'readwrite' })
  })

  it('reload restores the handle from idb', async () => {
    const h = fakeHandle('x: 1')
    await setFileHandle('f2', asHandle(h))
    expect(await getFileHandle('f2')).toBe(h)
    expect((await fileAdapter('f2').load()).text).toBe('x: 1')
  })

  it('without permission: save reports it and writes nothing; requestAccess then saves', async () => {
    const h = fakeHandle('a: 1', 'prompt')
    await setFileHandle('f3', asHandle(h))
    const a = fileAdapter('f3')
    const err = await a.save('a: 2', '1000:4').catch((e) => e)
    expect(err).toMatchObject({ code: 'permission', message: "Linkr can't save to links.yaml until you allow it. Select Allow saving." })
    expect(h.createWritable).not.toHaveBeenCalled()
    expect(await a.requestAccess!()).toBe(true)
    expect(h.requestPermission).toHaveBeenCalledWith({ mode: 'readwrite' })
    await a.save('a: 2', '1000:4')
    expect(h.disk.text).toBe('a: 2')
  })

  it('file changed on disk since load → conflict, nothing written', async () => {
    const h = fakeHandle()
    await setFileHandle('f4', asHandle(h))
    const a = fileAdapter('f4')
    const { version } = await a.load()
    h.disk.lastModified = 5000
    await expect(a.save('a: 2', version)).rejects.toMatchObject({ code: 'conflict' })
    expect(h.disk.text).toBe('a: 1')
  })
})

describe('fileAdapter write failure', () => {
  it('aborts the writable so the file is left untouched', async () => {
    const h = fakeHandle()
    const abort = vi.fn(async () => {})
    h.createWritable.mockResolvedValueOnce({ write: async () => Promise.reject(new Error('disk full')), close: vi.fn(), abort } as never)
    await setFileHandle('f5', asHandle(h))
    const a = fileAdapter('f5')
    const { version } = await a.load()
    await expect(a.save('a: 2', version)).rejects.toThrow('disk full')
    expect(abort).toHaveBeenCalled()
  })
})

describe('fileAdapter without a handle', () => {
  it('labels download fallback when the API is missing, and skips autosave', async () => {
    expect(supportsFileAccess()).toBe(false)
    const a = fileAdapter('none')
    expect(a.label).toBe('Download on save')
    await a.load().catch(() => {})
    expect(a.autosave).toBe(false)
    vi.stubGlobal('showOpenFilePicker', vi.fn())
    expect(supportsFileAccess()).toBe(true)
  })

  it('load is unsupported, save downloads', async () => {
    const a = fileAdapter('none')
    await expect(a.load()).rejects.toMatchObject({ code: 'unsupported' })
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    expect(await a.save('t', null)).toEqual({ version: null })
    expect(click).toHaveBeenCalled()
  })
})

describe('shared drives (SMB / UNC)', () => {
  it.each(['NotAllowedError', 'NoModificationAllowedError', 'InvalidStateError'])(
    'a %s while writing says to check the folder, and never asks for permission',
    async (name) => {
      const h = fakeHandle()
      h.createWritable.mockRejectedValueOnce(new DOMException('no', name))
      await setFileHandle('s1', asHandle(h))
      const a = fileAdapter('s1')
      const { version } = await a.load()
      const err = await a.save('a: 2', version).catch((e) => e)
      expect(err).toMatchObject({ code: 'readonly', message: "Can't write to links.yaml: check you can write to its folder" })
      expect(h.disk.text).toBe('a: 1')
    },
  )

  it('a persistent grant ("Allow on every visit") saves without a prompt', async () => {
    const h = fakeHandle()
    await setFileHandle('s2', asHandle(h))
    const a = fileAdapter('s2') // a fresh adapter, as after a reload
    await a.save('a: 2', (await a.load()).version)
    expect(h.disk.text).toBe('a: 2')
    expect(h.requestPermission).not.toHaveBeenCalled()
  })

  it('peek returns the version on disk, or null without a handle or read access', async () => {
    const h = fakeHandle()
    await setFileHandle('s3', asHandle(h))
    const a = fileAdapter('s3')
    expect(await a.peek!()).toBe('1000:4')
    h.disk.lastModified = 2000
    expect(await a.peek!()).toBe('2000:4')
    h.perm = 'prompt'
    expect(await a.peek!()).toBeNull()
    expect(h.requestPermission).not.toHaveBeenCalled()
    expect(await fileAdapter('none').peek!()).toBeNull()
  })

  it('peek on a moved or deleted file is not-found, naming the file', async () => {
    const h = fakeHandle()
    h.getFile.mockRejectedValue(new DOMException('gone', 'NotFoundError'))
    await setFileHandle('s4', asHandle(h))
    await expect(fileAdapter('s4').peek!()).rejects.toMatchObject({ code: 'not-found', message: "Can't find links.yaml: it may have moved" })
  })
})
