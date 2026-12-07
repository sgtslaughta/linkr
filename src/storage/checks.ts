import { decrypt, encrypt, isEncrypted } from '../crypto/crypto'
import type { Collection, Group } from '../model/types'
import { parseCollection } from '../model/yaml'
import { explain } from './connect'
import type { FileHandle } from './file'
import { tokenInfo } from './github'
import { gitlabUserId, secureHost } from './gitlab'
import { createAdapter } from './registry'
import { StorageError, type Loaded, type SourceConfig, type StorageAdapter } from './types'
import { probeWrite, TOKEN_HOWTO, type Outcome } from './writeProbe'

export type RowId = 'reach' | 'read' | 'write' | 'encryption' | 'library'
export type RowStatus = 'pending' | 'pass' | 'fail' | 'na'
export interface CheckRow {
  id: RowId
  label: string
  status: RowStatus
  text: string
  hint?: string
  /** The row offers a control: a button needing a user gesture (file permission), or a passphrase field. */
  action?: 'grant' | 'passphrase'
}
export interface CheckInput {
  cfg: SourceConfig
  token?: string
  passphrase?: string
  /** File kind with File System Access: the picked handle (not stored yet). */
  handle?: FileHandle
  /** File kind without it: the picked file's text. */
  text?: string
}
export interface RemoteInfo {
  /** Something is there to read (not empty, not to be created). */
  exists: boolean
  encrypted: boolean
  collection: Collection | null
  links: number
  groups: number
}
export interface CheckResult {
  rows: CheckRow[]
  remote: RemoteInfo
  /** Reach and Read passed. */
  canContinue: boolean
}

const LABEL: Record<RowId, string> = { reach: 'Reach', read: 'Read', write: 'Write', encryption: 'Encryption', library: 'Library' }
const CREATABLE: SourceConfig['kind'][] = ['github-file', 'gitlab-file', 's3', 'file']
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export function count(groups: Group[]): { links: number; groups: number } {
  return groups.reduce(
    (a, g) => {
      const c = count(g.groups)
      return { links: a.links + g.links.length + c.links, groups: a.groups + 1 + c.groups }
    },
    { links: 0, groups: 0 },
  )
}

const place = (cfg: SourceConfig, handle?: FileHandle): string => {
  const host = (u: string) => (URL.canParse(u) ? new URL(u).host : u)
  switch (cfg.kind) {
    case 'idb': return 'this browser'
    case 'file': return handle?.name ?? 'the file'
    case 'url': return host(cfg.url)
    case 'gist':
    case 'github-file': return 'GitHub'
    case 'gitlab-snippet':
    case 'gitlab-file': return host(cfg.host)
    case 's3': return host(cfg.endpoint)
  }
}

/** Every secret and its parts (S3 packs two keys in one token). */
function secretsOf(inp: CheckInput): string[] {
  const out = [inp.token, inp.passphrase]
  try {
    const c = JSON.parse(inp.token ?? '')
    out.push(c?.accessKeyId, c?.secretAccessKey)
  } catch {
    /* not packed */
  }
  return out.filter((s): s is string => typeof s === 'string' && s.length >= 4)
}

/** Read what the source holds now; null → nothing yet (a new store, Gist or snippet). */
async function read(inp: CheckInput, adapter: StorageAdapter | null): Promise<Loaded | null> {
  const { cfg, handle, token = '' } = inp
  if (cfg.kind === 'idb') return null
  if (cfg.kind === 'file') {
    if (handle) {
      const f = await handle.getFile()
      return { text: await f.text(), version: `${f.lastModified}:${f.size}` }
    }
    return { text: inp.text ?? '', version: null }
  }
  // new Gist / snippet: reach the account instead (proves the host and the token)
  if (cfg.kind === 'gist' && !cfg.gistId) {
    await tokenInfo(token)
    return null
  }
  if (cfg.kind === 'gitlab-snippet' && !cfg.snippetId) {
    await gitlabUserId(cfg.host, token)
    return null
  }
  return adapter!.load()
}

/**
 * Live checks for a source being set up: Reach, Read, Write (proven without changing data), Encryption, Library.
 * `onUpdate` sees the rows as each finishes. No secret ever appears in a row.
 */
export async function checkSource(inp: CheckInput, onUpdate?: (rows: CheckRow[]) => void): Promise<CheckResult> {
  const { cfg, passphrase } = inp
  const secrets = secretsOf(inp)
  const scrub = (s?: string) => (s === undefined ? s : secrets.reduce((t, x) => t.split(x).join('•••'), s))
  const ids: RowId[] = ['reach', 'read', 'write', ...(passphrase ? (['encryption'] as const) : []), 'library']
  let rows: CheckRow[] = ids.map((id) => ({ id, label: LABEL[id], status: 'pending', text: 'Checking…' }))
  const set = (id: RowId, o: Outcome) => {
    const r: CheckRow = { id, label: LABEL[id], status: o.status, text: scrub(o.text)!, hint: scrub(o.hint), action: o.action }
    rows = rows.some((x) => x.id === id) ? rows.map((x) => (x.id === id ? r : x)) : [...rows.slice(0, -1), r, rows[rows.length - 1]]
    onUpdate?.(rows)
  }
  const remote: RemoteInfo = { exists: false, encrypted: false, collection: null, links: 0, groups: 0 }
  const skip = (why: string) => rows.filter((r) => r.status === 'pending').forEach((r) => set(r.id, { status: 'na', text: why }))
  const done = (): CheckResult => ({ rows, remote, canContinue: rows[0].status === 'pass' && rows[1].status === 'pass' })
  onUpdate?.(rows)

  let adapter: StorageAdapter | null = null
  let loaded: Loaded | null = null
  try {
    if ('host' in cfg && !secureHost(cfg.host)) throw new StorageError('auth', 'GitLab host must use https')
    if (!['idb', 'file'].includes(cfg.kind)) adapter = createAdapter(cfg, inp.token ?? null)
    loaded = await read(inp, adapter)
  } catch (e) {
    const c = e instanceof StorageError ? e.code : ''
    const why = explain(e, cfg)
    if (c === 'network' || /must use https/.test(e instanceof Error ? e.message : '')) {
      set('reach', { status: 'fail', text: /https/.test(why) ? why : `Couldn’t reach ${place(cfg)}.`, hint: why })
      skip('Skipped until Linkr can reach it.')
      return done()
    }
    set('reach', { status: 'pass', text: `Reached ${place(cfg, inp.handle)}.` })
    if (c === 'not-found' && CREATABLE.includes(cfg.kind)) set('read', { status: 'pass', text: 'Not there yet — Linkr will create it.' })
    else {
      set('read', { status: 'fail', text: why, hint: c === 'auth' ? TOKEN_HOWTO[cfg.kind] : undefined })
      skip('Skipped until Linkr can read it.')
      return done()
    }
  }
  if (rows[0].status === 'pending') {
    set('reach', { status: 'pass', text: cfg.kind === 'idb' ? 'This browser can store data.' : `Reached ${place(cfg, inp.handle)}.` })
    set('read', {
      status: 'pass',
      text: loaded?.text.trim() ? 'Read the file.' : cfg.kind === 'idb' ? 'A new, empty library in this browser.' : 'Not there yet — Linkr will create it.',
    })
  }
  const text = loaded?.text.trim() ? loaded.text : null
  set('write', adapter || cfg.kind === 'idb' || cfg.kind === 'file' ? await probeWrite({ cfg, token: inp.token ?? '', adapter: adapter!, remote: text ? loaded : null, handle: inp.handle }) : { status: 'na', text: 'Skipped.' })

  remote.exists = !!text
  remote.encrypted = !!text && isEncrypted(text)
  let plain = text && !remote.encrypted ? text : null
  if (passphrase) {
    try {
      if ((await decrypt(await encrypt('linkr check', passphrase), passphrase)) !== 'linkr check') throw new Error('round trip')
      if (remote.encrypted) plain = await decrypt(text!, passphrase)
      set('encryption', { status: 'pass', text: remote.encrypted ? 'The passphrase opens this file.' : 'Encrypts and decrypts with this passphrase.' })
    } catch {
      set('encryption', { status: 'fail', text: 'This passphrase doesn’t open the file.', hint: 'Use the passphrase it was encrypted with. Check for typos.', action: remote.encrypted ? 'passphrase' : undefined })
    }
  } else if (remote.encrypted) {
    set('encryption', { status: 'fail', text: 'This file is encrypted.', hint: 'Enter its passphrase to check that it opens.', action: 'passphrase' })
  }

  if (!text) set('library', { status: 'na', text: 'Empty: nothing there yet.' })
  else if (plain === null) set('library', { status: 'na', text: 'Locked: needs the right passphrase to look inside.' })
  else {
    const r = parseCollection(plain)
    if (!r.ok) set('library', { status: 'fail', text: `Not a valid linkr.yaml: ${r.error}`, hint: 'Fix the file, or choose another.' })
    else {
      Object.assign(remote, { collection: r.collection }, count(r.collection.groups))
      set('library', { status: 'pass', text: `Found ${plural(remote.links, 'link')} in ${plural(remote.groups, 'group')}` })
    }
  }
  return done()
}
