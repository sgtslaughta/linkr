import { isSafeUrl, trimTrail } from '../model/url'

export type DropItem = { url: string; title?: string }
export type DropPayload =
  | { kind: 'urls'; items: DropItem[]; truncated?: true }
  | { kind: 'file'; name: string; text: string; many?: true }
  | null

/** At most this many urls per drop or paste; titles are cut to this many characters. */
export const MAX_DROP = 500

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
  const safe = items.filter((i) => isSafeUrl(i.url)).map((i) => (i.title ? { ...i, title: i.title.slice(0, MAX_DROP) } : i))
  if (!safe.length) return null
  return safe.length > MAX_DROP ? { kind: 'urls', items: safe.slice(0, MAX_DROP), truncated: true } : { kind: 'urls', items: safe }
}
const lines = (s: string) => s.split(/\r?\n/).map((l) => l.trim())

/** Whitespace-separated http(s) tokens; the keyboard path, so urls only. */
export function readPaste(text: string): DropPayload {
  const tokens = text.split(/\s+/).map((t) => t.replace(/^[(<["']+/, '')).filter((t) => /^https?:/i.test(t))
  return urls(tokens.map((t) => ({ url: trimTrail(t.slice(0, 2048)) }))) // cap first: trimTrail is O(n²) on closers
}

/** Precedence: file → text/x-moz-url → text/uri-list → text/plain. Unsafe urls are dropped. */
export async function readDrop(dt: DataTransfer): Promise<DropPayload> {
  const types = Array.from(dt.types ?? [])
  if (types.includes('Files')) {
    const f = dropFile(dt.files)
    if (f) return { kind: 'file', name: f.name, text: await f.text(), ...(dt.files.length > 1 ? { many: true as const } : {}) }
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
