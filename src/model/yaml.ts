import { parse, stringify } from 'yaml'
import { DEFAULT_SETTINGS, type Collection, type Group, type Link, type Settings, type TrashEntry } from './types'
import { newId } from './ids'
import { isSafeUrl } from './url'

export interface Issue {
  path: string
  message: string
}
export type ParseResult =
  | { ok: true; collection: Collection; issues: Issue[]; readOnly: boolean }
  | { ok: false; error: string }

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

interface Ctx {
  issues: Issue[]
  ids: Set<string>
  shorts: Set<string>
  now: string
}

function fixId(raw: Raw, kind: 'link' | 'group', path: string, ctx: Ctx): string {
  let id = typeof raw.id === 'string' && raw.id ? raw.id : ''
  if (!id || ctx.ids.has(id)) {
    ctx.issues.push({ path, message: id ? `Duplicate id "${id}"` : 'Missing id' })
    do id = newId(kind)
    while (ctx.ids.has(id))
  }
  ctx.ids.add(id)
  return id
}

function stamps(raw: Raw, ctx: Ctx) {
  const s = (v: unknown) => (typeof v === 'string' && v ? v : ctx.now)
  return { added: s(raw.added), updated: s(raw.updated) }
}

function normLink(raw: Raw, path: string, ctx: Ctx): Link | null {
  if (typeof raw.url !== 'string' || !isSafeUrl(raw.url)) {
    ctx.issues.push({ path, message: 'Unsafe URL removed' })
    return null
  }
  const link = { ...raw, id: fixId(raw, 'link', path, ctx), url: raw.url, title: typeof raw.title === 'string' ? raw.title : raw.url, ...stamps(raw, ctx) } as Link
  if (typeof link.short === 'string' && link.short) {
    if (ctx.shorts.has(link.short)) ctx.issues.push({ path, message: `Duplicate shortname "${link.short}"` })
    ctx.shorts.add(link.short)
  }
  return link
}

function normGroup(raw: Raw, path: string, ctx: Ctx): Group {
  const id = fixId(raw, 'group', path, ctx)
  const links = arr(raw.links).flatMap((l, i) => {
    const p = `${path}.links[${i}]`
    return isObj(l) ? normLink(l, p, ctx) ?? [] : (ctx.issues.push({ path: p, message: 'Invalid link removed' }), [])
  })
  const groups = arr(raw.groups).flatMap((g, i) => (isObj(g) ? [normGroup(g, `${path}.groups[${i}]`, ctx)] : []))
  return { ...raw, id, name: typeof raw.name === 'string' ? raw.name : 'Untitled', ...stamps(raw, ctx), links, groups } as Group
}

function normTrash(raw: unknown, i: number, ctx: Ctx): TrashEntry[] {
  if (!isObj(raw) || !isObj(raw.item)) return []
  const path = `trash[${i}]`
  const item = 'links' in raw.item || !('url' in raw.item) ? normGroup(raw.item, path, ctx) : normLink(raw.item, path, ctx)
  if (!item) return []
  return [{ ...raw, item, from: typeof raw.from === 'string' ? raw.from : '', deleted: typeof raw.deleted === 'string' ? raw.deleted : ctx.now }]
}

export function parseCollection(text: string): ParseResult {
  let doc: unknown
  try {
    doc = parse(text)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  const raw: Raw = isObj(doc) ? doc : {}
  const ctx: Ctx = { issues: [], ids: new Set(), shorts: new Set(), now: new Date().toISOString() }
  const settings = { ...structuredClone(DEFAULT_SETTINGS), ...(isObj(raw.settings) ? raw.settings : {}) } as Settings
  const version = typeof raw.version === 'number' ? raw.version : 1
  const groups = arr(raw.groups).flatMap((g, i) => (isObj(g) ? [normGroup(g, `groups[${i}]`, ctx)] : []))
  const trash = arr(raw.trash).flatMap((t, i) => normTrash(t, i, ctx))
  return { ok: true, collection: { ...raw, version, settings, groups, trash }, issues: ctx.issues, readOnly: version > 1 }
}

export function serializeCollection(c: Collection): string {
  const { version, settings, groups, trash, ...rest } = c
  return stringify({ version, settings, groups, trash, ...rest }, { lineWidth: 0 })
}
