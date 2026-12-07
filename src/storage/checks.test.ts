import { afterEach, describe, expect, it, vi } from 'vitest'
import { encrypt } from '../crypto/crypto'
import { checkSource, type CheckResult, type RowId } from './checks'
import { packS3Creds } from './s3'
import { coll, link, yaml } from './testkit'
import type { SourceConfig } from './types'

const TOKEN = 'ghp_SUPERSECRET_token_123'
const LIB = yaml(coll(link('l_aaaaaaa1'), link('l_aaaaaaa2')))
afterEach(() => vi.unstubAllGlobals())

type Handler = (url: string, method: string, headers: Headers) => Response | Error
/** A fake fetch routed by URL; Request objects (S3, signed) and (url, init) calls both work. */
function serve(h: Handler) {
  const f = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const r = input instanceof Request ? input : new Request(String(input), init)
    const out = h(r.url, r.method, r.headers)
    if (out instanceof Error) throw out
    return out
  })
  vi.stubGlobal('fetch', f)
  return f
}
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))
const row = (r: CheckResult, id: RowId) => r.rows.find((x) => x.id === id)!
const st = (r: CheckResult) => Object.fromEntries(r.rows.map((x) => [x.id, x.status]))
const noSecret = (r: CheckResult) => {
  const all = JSON.stringify(r.rows)
  expect(all).not.toContain(TOKEN)
  expect(all).not.toContain('SUPERSECRET')
}

const gist: SourceConfig = { id: 's_1', name: 'G', kind: 'gist', gistId: 'abc' }
const ghFile: SourceConfig = { id: 's_2', name: 'R', kind: 'github-file', owner: 'o', repo: 'r', path: 'linkr.yaml', branch: 'main' }
const glFile: SourceConfig = { id: 's_3', name: 'L', kind: 'gitlab-file', host: 'https://gl.test', projectId: 'g/p', path: 'linkr.yaml', branch: 'main' }
const s3: SourceConfig = { id: 's_4', name: 'S', kind: 's3', endpoint: 'https://s3.test', bucket: 'bk', key: 'linkr.yaml', region: 'us-east-1', pathStyle: true }
const url: SourceConfig = { id: 's_5', name: 'U', kind: 'url', url: 'https://x.test/linkr.yaml' }

describe('checkSource: GitHub Gist', () => {
  const gistBody = { files: { 'linkr.yaml': { content: LIB } }, history: [{ version: 'v1' }], owner: { login: 'me' } }
  it('ok: reach, read, write (gist scope + own gist), library counts', async () => {
    serve((u) => (u.endsWith('/user') ? json({ login: 'me' }, 200, { 'x-oauth-scopes': 'gist, repo' }) : json(gistBody)))
    const r = await checkSource({ cfg: gist, token: TOKEN })
    expect(st(r)).toEqual({ reach: 'pass', read: 'pass', write: 'pass', library: 'pass' })
    expect(row(r, 'library').text).toBe('Found 2 links in 1 group')
    expect(r.canContinue).toBe(true)
    expect(r.remote.links).toBe(2)
  })
  it('401 → read fails with clear text, no token anywhere', async () => {
    serve(() => json({ message: `Bad credentials ${TOKEN}` }, 401))
    const r = await checkSource({ cfg: gist, token: TOKEN })
    expect(st(r)).toMatchObject({ reach: 'pass', read: 'fail' })
    expect(row(r, 'read').text).toMatch(/rejected this token/)
    expect(r.canContinue).toBe(false)
    noSecret(r)
  })
  it('404 on an existing Gist ID fails read', async () => {
    serve(() => json({}, 404))
    const r = await checkSource({ cfg: gist, token: TOKEN })
    expect(row(r, 'read').status).toBe('fail')
    expect(row(r, 'read').text).toMatch(/No Gist/)
  })
  it('a token without the gist scope fails write', async () => {
    serve((u) => (u.endsWith('/user') ? json({ login: 'me' }, 200, { 'x-oauth-scopes': 'repo' }) : json(gistBody)))
    const r = await checkSource({ cfg: gist, token: TOKEN })
    expect(row(r, 'write').status).toBe('fail')
    expect(row(r, 'write').hint).toMatch(/gist scope/)
    expect(r.canContinue).toBe(true)
  })
  it('network failure (CORS) fails reach and skips the rest', async () => {
    serve(() => new TypeError('Failed to fetch'))
    const r = await checkSource({ cfg: gist, token: TOKEN })
    expect(st(r)).toMatchObject({ reach: 'fail', read: 'na', write: 'na' })
    expect(r.canContinue).toBe(false)
  })
  it('a new Gist: reach via the account, Linkr will create it', async () => {
    serve(() => json({ login: 'me' }, 200, { 'x-oauth-scopes': 'gist' }))
    const r = await checkSource({ cfg: { ...gist, gistId: '' }, token: TOKEN })
    expect(st(r)).toMatchObject({ reach: 'pass', read: 'pass', write: 'pass' })
    expect(row(r, 'read').text).toMatch(/Not there yet/)
    expect(r.remote.exists).toBe(false)
  })
})

describe('checkSource: GitHub repo file', () => {
  const file = json({ content: b64(LIB), encoding: 'base64', sha: 's1' })
  it('push permission → write passes; 403 → read fails', async () => {
    serve((u) => (u.includes('/contents/') ? file.clone() : json({ private: true, permissions: { push: true } })))
    expect(row(await checkSource({ cfg: ghFile, token: TOKEN }), 'write').status).toBe('pass')
    serve(() => json({}, 403))
    const r = await checkSource({ cfg: ghFile, token: TOKEN })
    expect(row(r, 'read').status).toBe('fail')
    noSecret(r)
  })
  it('a classic token without the repo scope fails write even with push permission', async () => {
    serve((u) => (u.includes('/contents/') ? file.clone() : json({ private: true, permissions: { push: true } }, 200, { 'x-oauth-scopes': 'read:user, gist' })))
    const r = await checkSource({ cfg: ghFile, token: TOKEN })
    expect(row(r, 'write')).toMatchObject({ status: 'fail', text: expect.stringMatching(/repo scope/) })
  })
  it('no push permission → write fails', async () => {
    serve((u) => (u.includes('/contents/') ? file.clone() : json({ private: true, permissions: { push: false } })))
    expect(row(await checkSource({ cfg: ghFile, token: TOKEN }), 'write').status).toBe('fail')
  })
  it('missing file → not there yet', async () => {
    serve((u) => (u.includes('/contents/') ? json({}, 404) : json({ private: true, permissions: { push: true } })))
    const r = await checkSource({ cfg: ghFile, token: TOKEN })
    expect(row(r, 'read')).toMatchObject({ status: 'pass', text: expect.stringMatching(/Not there yet/) })
    expect(r.canContinue).toBe(true)
  })
})

describe('checkSource: GitLab repo file', () => {
  const file = () => json({ content: b64(LIB), last_commit_id: 'c1' })
  it('access level 20 (Reporter) → write fails; 30 passes', async () => {
    serve((u) => (u.includes('/repository/files/') ? file() : json({ permissions: { project_access: { access_level: 20 }, group_access: null } })))
    const r = await checkSource({ cfg: glFile, token: TOKEN })
    expect(row(r, 'write').status).toBe('fail')
    expect(row(r, 'write').text).toMatch(/Reporter \(20\)/)
    serve((u) => (u.includes('/repository/files/') ? file() : json({ permissions: { project_access: { access_level: 20 }, group_access: { access_level: 30 } } })))
    expect(row(await checkSource({ cfg: glFile, token: TOKEN }), 'write').status).toBe('pass')
  })
  it('plain http to a remote host is refused before any request', async () => {
    const f = serve(() => json({}))
    const r = await checkSource({ cfg: { ...glFile, host: 'http://gl.test' }, token: TOKEN })
    expect(row(r, 'reach').status).toBe('fail')
    expect(row(r, 'reach').text).toMatch(/https/)
    expect(f).not.toHaveBeenCalled()
  })
})

describe('checkSource: S3', () => {
  const creds = packS3Creds('AKID', 'S3_SUPERSECRET_key')
  /** An existing object (HEAD answers `headTag`); PUTs answer `put`; every request's method is logged in order. */
  function bucket(put: number, headTag = '"e1"') {
    const puts: { body: string; ifMatch: string | null }[] = []
    const order: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (r: Request) => {
        order.push(r.method)
        if (r.method === 'PUT') {
          puts.push({ body: await r.text(), ifMatch: r.headers.get('if-match') })
          return new Response(null, { status: put, headers: { ETag: '"e1"' } })
        }
        return new Response(r.method === 'HEAD' ? null : LIB, { status: 200, headers: { ETag: r.method === 'HEAD' ? headTag : '"e1"' } })
      }),
    )
    return Object.assign(puts, { order })
  }
  it('write check: 409 is not a permission answer → couldn’t confirm', async () => {
    bucket(409)
    const r = await checkSource({ cfg: s3, token: creds })
    expect(row(r, 'write')).toMatchObject({ status: 'na', text: expect.stringMatching(/Couldn’t confirm/) })
  })
  it('write check: a source added read-only is never probed', async () => {
    const puts = bucket(412)
    const r = await checkSource({ cfg: { ...s3, readOnly: true }, token: creds })
    expect(puts).toHaveLength(0)
    expect(row(r, 'write')).toMatchObject({ status: 'na', text: 'Read-only (not checked)' })
  })
  it('write check: object deleted between the read and the HEAD → no PUT', async () => {
    const puts: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (r: Request) => {
        if (r.method === 'PUT') return puts.push('PUT'), new Response(null, { status: 412 })
        if (r.method === 'HEAD') return new Response(null, { status: 404 })
        return new Response(LIB, { headers: { ETag: '"e1"' } })
      }),
    )
    const r = await checkSource({ cfg: s3, token: creds })
    expect(puts).toHaveLength(0)
    expect(row(r, 'write').status).not.toBe('pass')
  })
  it('write check: changed elsewhere since the read → no PUT at all', async () => {
    const puts = bucket(200, '"e2"')
    const r = await checkSource({ cfg: s3, token: creds })
    expect(puts).toHaveLength(0)
    expect(row(r, 'write')).toMatchObject({ status: 'na', text: expect.stringMatching(/changed elsewhere/) })
  })
  it('write check: a PUT with a deliberately wrong If-Match; 412 → allowed, nothing written', async () => {
    const puts = bucket(412)
    const r = await checkSource({ cfg: s3, token: creds })
    expect(st(r)).toEqual({ reach: 'pass', read: 'pass', write: 'pass', library: 'pass' })
    expect(puts).toHaveLength(1)
    expect(puts[0].body).toBe(LIB)
    expect(puts[0].ifMatch).not.toBe('"e1"')
    expect(JSON.stringify(r.rows)).not.toContain('SUPERSECRET')
  })
  it('write check: 403 → write fails', async () => {
    bucket(403)
    expect(row(await checkSource({ cfg: s3, token: creds }), 'write').status).toBe('fail')
  })
  it('write check: 2xx → the store ignores conditional writes: –, no retry', async () => {
    const puts = bucket(200)
    const r = await checkSource({ cfg: s3, token: creds })
    expect(row(r, 'write')).toMatchObject({ status: 'na', text: expect.stringMatching(/ignores conditional writes/) })
    expect(puts).toHaveLength(1)
    expect(puts.order).toEqual(['GET', 'HEAD', 'PUT']) // the HEAD guard ran first
  })
  it('missing object: will create on finish, no write now', async () => {
    const f = serve(() => new Response(null, { status: 404 }))
    const r = await checkSource({ cfg: s3, token: creds })
    expect(row(r, 'read').text).toMatch(/Not there yet/)
    expect(row(r, 'write')).toMatchObject({ status: 'na', text: expect.stringMatching(/Will create/) })
    expect(f.mock.calls.every(([q]) => (q as Request).method !== 'PUT')).toBe(true)
  })
  it('CORS failure → reach fails with the CORS hint', async () => {
    serve(() => new TypeError('Failed to fetch'))
    const r = await checkSource({ cfg: s3, token: creds })
    expect(row(r, 'reach')).toMatchObject({ status: 'fail', hint: expect.stringMatching(/CORS/) })
  })
  it('403 on the write → write fails, read still passes', async () => {
    serve((_, m) => (m === 'PUT' ? new Response(null, { status: 403 }) : new Response(m === 'HEAD' ? null : LIB, { headers: { ETag: '"e1"' } })))
    const r = await checkSource({ cfg: s3, token: creds })
    expect(st(r)).toMatchObject({ read: 'pass', write: 'fail' })
  })
})

describe('checkSource: URL, browser, file', () => {
  it('URL: write is not applicable (read-only), never a failure', async () => {
    serve(() => new Response(LIB))
    const r = await checkSource({ cfg: url })
    expect(row(r, 'write')).toMatchObject({ status: 'na', text: 'Read-only source' })
    expect(r.canContinue).toBe(true)
  })
  it('URL: parse error names the problem', async () => {
    serve(() => new Response('groups: [\n  bad'))
    const r = await checkSource({ cfg: url })
    expect(row(r, 'library').status).toBe('fail')
    expect(row(r, 'library').text).toMatch(/line/i)
  })
  it('browser storage always passes', async () => {
    const r = await checkSource({ cfg: { id: 's_n', name: 'B', kind: 'idb' } })
    expect(st(r)).toMatchObject({ reach: 'pass', read: 'pass', write: 'pass' })
  })
  it('file: a prompt permission offers a grant action in the write row', async () => {
    const handle = {
      name: 'linkr.yaml',
      getFile: async () => new File([LIB], 'linkr.yaml'),
      createWritable: async () => ({ write: async () => {}, close: async () => {} }),
      queryPermission: async ({ mode }: { mode: string }) => (mode === 'read' ? 'granted' : 'prompt') as PermissionState,
    }
    const r = await checkSource({ cfg: { id: 's_f', name: 'F', kind: 'file' }, handle })
    expect(row(r, 'write')).toMatchObject({ status: 'fail', action: 'grant' })
    expect(row(r, 'library').text).toBe('Found 2 links in 1 group')
  })
})

describe('checkSource: encryption', () => {
  it('round trip with the passphrase; an encrypted file must open with it', async () => {
    const sealed = await encrypt(LIB, 'right passphrase')
    serve(() => new Response(sealed))
    const ok = await checkSource({ cfg: url, passphrase: 'right passphrase' })
    expect(row(ok, 'encryption').status).toBe('pass')
    expect(row(ok, 'library').text).toBe('Found 2 links in 1 group')
    serve(() => new Response(sealed))
    const bad = await checkSource({ cfg: url, passphrase: 'wrong passphrase' })
    expect(row(bad, 'encryption').status).toBe('fail')
    expect(JSON.stringify(bad.rows)).not.toContain('wrong passphrase')
  })
  it('an encrypted file without a passphrase says so', async () => {
    const sealed = await encrypt(LIB, 'pw pw pw pw')
    serve(() => new Response(sealed))
    const r = await checkSource({ cfg: url })
    expect(row(r, 'encryption')).toMatchObject({ status: 'fail', text: expect.stringMatching(/encrypted/), action: 'passphrase' })
  })
  it('a wrong passphrase can be tried again from the row', async () => {
    const sealed = await encrypt(LIB, 'pw pw pw pw')
    serve(() => new Response(sealed))
    const r = await checkSource({ cfg: url, passphrase: 'nope nope' })
    expect(row(r, 'encryption')).toMatchObject({ status: 'fail', action: 'passphrase' })
  })
  it('reports rows as they finish', async () => {
    serve(() => new Response(LIB))
    const seen: string[] = []
    await checkSource({ cfg: url }, (rows) => seen.push(rows.map((x) => (x.status === 'pending' ? '.' : 'x')).join('')))
    expect(seen[0]).toMatch(/^\.+$/) // all pending first
    expect(seen.length).toBeGreaterThan(1)
  })
})
