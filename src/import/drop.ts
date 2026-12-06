import { isSafeUrl } from '../model/url'

export type DropItem = { url: string; title?: string }
export type DropPayload = { kind: 'urls'; items: DropItem[] } | { kind: 'file'; name: string; text: string } | null

const DROP_TYPES = ['Files', 'text/uri-list', 'text/x-moz-url', 'text/plain']
const FILE_EXT = /\.(html?|ya?ml|json)$/i

/** True for external drags we can use; dnd-kit's own drags carry no such types. */
export function acceptsDrop(types: readonly string[]): boolean {
  return types.some((t) => DROP_TYPES.includes(t))
}

/** The first bookmarks/Linkr file in a drop, if any. */
export function dropFile(files: ArrayLike<File> | null | undefined): File | undefined {
  return Array.from(files ?? []).find((f) => FILE_EXT.test(f.name))
}

const urls = (items: DropItem[]): DropPayload => {
  const safe = items.filter((i) => isSafeUrl(i.url))
  return safe.length ? { kind: 'urls', items: safe } : null
}
const lines = (s: string) => s.split(/\r?\n/).map((l) => l.trim())

/** Whitespace-separated http(s) tokens; the keyboard path, so urls only. */
export function readPaste(text: string): DropPayload {
  return urls(text.split(/\s+/).filter((t) => /^https?:/i.test(t)).map((url) => ({ url })))
}

/** Precedence: file → text/x-moz-url → text/uri-list → text/plain. Unsafe urls are dropped. */
export async function readDrop(dt: DataTransfer): Promise<DropPayload> {
  const types = Array.from(dt.types ?? [])
  if (types.includes('Files')) {
    const f = dropFile(dt.files)
    if (f) return { kind: 'file', name: f.name, text: await f.text() }
  }
  const moz = types.includes('text/x-moz-url') && dt.getData('text/x-moz-url')
  if (moz) {
    const l = lines(moz)
    const items: DropItem[] = []
    for (let i = 0; i < l.length; i += 2) if (l[i]) items.push(l[i + 1] ? { url: l[i], title: l[i + 1] } : { url: l[i] })
    return urls(items)
  }
  const list = types.includes('text/uri-list') && dt.getData('text/uri-list')
  if (list) return urls(lines(list).filter((l) => l && !l.startsWith('#')).map((url) => ({ url })))
  return types.includes('text/plain') ? readPaste(dt.getData('text/plain')) : null
}
