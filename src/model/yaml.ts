import { parse, stringify } from 'yaml'
import { DEFAULT_SETTINGS, FORMAT_VERSION, type Collection, type Group, type Link, type Settings, type TrashEntry } from './types'
import { newId } from './ids'
import { isRemoteIcon, isSafeIcon } from './iconUrl'
import { isGlyphId } from './glyphId'
import { isSafeUrl } from './url'
import { normTable } from './tableSettings'
import { SORT_KEYS } from './sort'

export interface Issue {
  path: string
  message: string
}
export type ParseResult =
  | { ok: true; collection: Collection; issues: Issue[]; readOnly: boolean }
  | { ok: false; error: string }

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '')
const isHttp = (u: string) => isSafeUrl(u) && /^https?:/i.test(u.trim())
/** linkUrl: the link's URL; groups and types have none, so they may not use a remote icon URL. */
function iconOk(i: string, linkUrl?: string): boolean {
  if (/^(lucide|simple|mono|logos|fun):/i.test(i)) return isGlyphId(i)
  // Stored icons keep any size; isSafeIcon is the same check the add route and renderer use.
  if (/^[a-z][a-z0-9+.-]*:/i.test(i)) return isSafeIcon(i, linkUrl, Infinity)
  return i.length <= 8
}
/**
 * Unsafe icons (script, SVG, unknown schemes) are removed. A well-formed image URL that may not load here
 * (another site than the link, or on a group or type) is kept in the file, ignored at render, and reported.
 */
function checkIcon(o: Raw, path: string, ctx: Ctx, linkUrl?: string): void {
  if (typeof o.icon !== 'string' || !o.icon) return
  const icon = o.icon.trim()
  if (iconOk(icon, linkUrl)) return
  if (isRemoteIcon(icon)) {
    const why = linkUrl ? 'different site than the link' : 'groups and types cannot load image URLs'
    ctx.ignored.set(why, [...(ctx.ignored.get(why) ?? []), path])
    return
  }
  ctx.issues.push({ path, message: 'Unsafe icon removed' })
  delete o.icon
}
/** "N icons ignored: <why> (first path + up to 3 more, +K more)", one issue per reason. */
function ignoredIssues(ignored: Map<string, string[]>): Issue[] {
  return [...ignored].map(([why, paths]) => {
    const n = paths.length
    const more = n > 4 ? ` +${n - 4} more` : ''
    return { path: paths[0], message: `${n} icon${n === 1 ? '' : 's'} ignored: ${why} (${paths.slice(0, 4).join(', ')}${more})` }
  })
}
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

interface Ctx {
  issues: Issue[]
  /** Ignored-icon paths by reason: reported as one issue per reason (see ignoredIssues). */
  ignored: Map<string, string[]>
  ids: Set<string>
  shorts: Set<string>
  now: string
}

function fixId(raw: Raw, kind: 'link' | 'group', path: string, ctx: Ctx): string {
  let id = typeof raw.id === 'string' && raw.id ? raw.id : ''
  // '@' is reserved: drag ids mark a view's copy of an item with `@<view>`
  if (!id || ctx.ids.has(id) || id.includes('@')) {
    ctx.issues.push({ path, message: !id ? 'Missing id' : id.includes('@') ? `Id "${id}" has an @` : `Duplicate id "${id}"` })
    do id = newId(kind)
    while (ctx.ids.has(id))
  }
  ctx.ids.add(id)
  return id
}

function stamps(raw: Raw, ctx: Ctx) {
  const s = (v: unknown) => str(v) || ctx.now
  return { added: s(raw.added), updated: s(raw.updated) }
}

function normLink(raw: Raw, path: string, ctx: Ctx): Link | null {
  if (typeof raw.url !== 'string' || !isSafeUrl(raw.url)) {
    ctx.issues.push({ path, message: 'Unsafe URL removed' })
    return null
  }
  const link = { ...raw, id: fixId(raw, 'link', path, ctx), url: raw.url, title: str(raw.title) || raw.url, ...stamps(raw, ctx) } as Link
  if (typeof link.preview === 'string' && link.preview && !isHttp(link.preview)) {
    ctx.issues.push({ path, message: 'Unsafe preview removed' })
    delete link.preview
  }
  checkIcon(link, path, ctx, link.url)
  if (typeof link.short === 'string' && link.short) {
    if (ctx.shorts.has(link.short)) ctx.issues.push({ path, message: `Duplicate shortname "${link.short}"` })
    ctx.shorts.add(link.short)
  }
  return link
}

function normGroup(raw: Raw, path: string, ctx: Ctx): Group {
  const id = fixId(raw, 'group', path, ctx)
  const g = { ...raw }
  if ('sort' in g && !SORT_KEYS.includes(g.sort as never)) {
    // an empty `sort:` is just unset
    if (g.sort != null && g.sort !== '') ctx.issues.push({ path: `${path}.sort`, message: `Unknown sort "${str(g.sort)}" removed` })
    delete g.sort
  }
  const links = arr(raw.links).flatMap((l, i) => {
    const p = `${path}.links[${i}]`
    return isObj(l) ? normLink(l, p, ctx) ?? [] : (ctx.issues.push({ path: p, message: 'Invalid link removed' }), [])
  })
  const groups = normGroups(arr(raw.groups), `${path}.groups`, ctx)
  checkIcon(g, path, ctx)
  return { ...g, id, name: str(raw.name) || 'Untitled', ...stamps(raw, ctx), links, groups } as Group
}

function normGroups(list: unknown[], path: string, ctx: Ctx): Group[] {
  return list.flatMap((g, i) => {
    if (isObj(g)) return [normGroup(g, `${path}[${i}]`, ctx)]
    ctx.issues.push({ path: `${path}[${i}]`, message: 'Invalid group removed' })
    return []
  })
}

function normTrash(raw: unknown, i: number, ctx: Ctx): TrashEntry[] {
  const path = `trash[${i}]`
  if (!isObj(raw) || !isObj(raw.item)) {
    ctx.issues.push({ path, message: 'Invalid trash entry removed' })
    return []
  }
  const item = 'url' in raw.item ? normLink(raw.item, path, ctx) : normGroup(raw.item, path, ctx)
  if (!item) return []
  return [{ ...raw, item, from: str(raw.from), deleted: str(raw.deleted) || ctx.now }]
}

export function parseCollection(text: string): ParseResult {
  let doc: unknown
  try {
    doc = parse(text)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  const raw: Raw = isObj(doc) ? doc : {}
  const ctx: Ctx = { issues: [], ignored: new Map(), ids: new Set(), shorts: new Set(), now: new Date().toISOString() }
  const settings = { ...structuredClone(DEFAULT_SETTINGS), ...(isObj(raw.settings) ? raw.settings : {}) } as Settings
  const version = typeof raw.version === 'number' && Number.isFinite(raw.version) ? raw.version : 1
  settings.types = arr(settings.types).flatMap((t, i) => {
    if (!isObj(t)) return []
    const c = { ...t }
    checkIcon(c, `settings.types[${i}]`, ctx)
    return [c]
  }) as unknown as Settings['types']
  settings.smart = arr(settings.smart).flatMap((s, i) => {
    const ok = isObj(s) && typeof s.name === 'string' && s.name.trim() && typeof s.query === 'string'
    if (!ok) {
      ctx.issues.push({ path: `settings.smart[${i}]`, message: 'Invalid smart collection removed' })
      return []
    }
    return [{ ...s, id: typeof s.id === 'string' && s.id ? s.id : newId('smart'), name: s.name as string, query: s.query as string }]
  })
  // v1 files wrote every default, so their duckduckgo was never a choice (see FORMAT_VERSION).
  if (version < 2 && settings.iconService === 'duckduckgo') {
    settings.iconService = 'direct'
    ctx.issues.push({ path: 'settings.iconService', message: 'iconService duckduckgo changed to direct, the new airgap-safe default. Set it again to keep it.' })
  }
  if (!['direct', 'duckduckgo', 'google', 'none'].includes(settings.iconService)) {
    ctx.issues.push({ path: 'settings.iconService', message: 'Invalid iconService, using direct' })
    settings.iconService = 'direct'
  }
  const table = normTable(settings.table, (path, message) => ctx.issues.push({ path, message }))
  if (table) settings.table = table
  else delete settings.table
  const groups = normGroups(arr(raw.groups), 'groups', ctx)
  const trash = arr(raw.trash).flatMap((t, i) => normTrash(t, i, ctx))
  ctx.issues.push(...ignoredIssues(ctx.ignored))
  const readOnly = version > FORMAT_VERSION
  return { ok: true, collection: { ...raw, version: Math.max(version, FORMAT_VERSION), settings, groups, trash }, issues: ctx.issues, readOnly }
}

export function serializeCollection(c: Collection): string {
  const { version, settings, groups, trash, ...rest } = c
  // Only changed settings are stored, so a later default change reaches every file.
  const defaults: Record<string, unknown> = DEFAULT_SETTINGS
  const changed = Object.fromEntries(Object.entries(settings).filter(([k, v]) => !(k in defaults) || JSON.stringify(v) !== JSON.stringify(defaults[k])))
  return stringify({ version, settings: changed, groups, trash, ...rest }, { lineWidth: 0 })
}
