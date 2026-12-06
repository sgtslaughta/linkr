import { afterEach, describe, expect, it, vi } from 'vitest'
import { CORS_HINT, packS3Creds, s3Adapter, s3Url } from './s3'

afterEach(() => vi.unstubAllGlobals())

const SECRET = 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'
const creds = packS3Creds('AKIDEXAMPLE', SECRET)
const cfg = { endpoint: 'https://s3.test', bucket: 'bk', key: 'dir/linkr.yaml', region: 'eu-west-1', pathStyle: true }

const res = (body: string | null, status = 200, etag?: string) =>
  new Response(body, { status, headers: etag ? { ETag: etag } : {} })
const mock = (...rs: Array<Response | Error>) => {
  const f = vi.fn<(r: Request) => Promise<Response>>()
  for (const r of rs) {
    if (r instanceof Error) f.mockRejectedValueOnce(r)
    else f.mockResolvedValueOnce(r)
  }
  vi.stubGlobal('fetch', f)
  return f
}
const EMPTY_SHA = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const X_SHA = '2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881'
const req = (f: ReturnType<typeof mock>, i = 0) => f.mock.calls[i][0]

describe('s3Url', () => {
  it('path-style puts the bucket in the path', () => {
    expect(s3Url(cfg)).toBe('https://s3.test/bk/dir/linkr.yaml')
  })
  it('virtual-host puts the bucket in the host', () => {
    expect(s3Url({ ...cfg, pathStyle: false })).toBe('https://bk.s3.test/dir/linkr.yaml')
  })
  it('encodes key segments, keeps slashes', () => {
    expect(s3Url({ ...cfg, endpoint: 'https://s3.test/', key: 'a b/c#d.yaml' })).toBe('https://s3.test/bk/a%20b/c%23d.yaml')
  })
})

describe('s3Adapter', () => {
  const a = s3Adapter(cfg, creds)
  it('loads the object; version is the ETag; request is SigV4-signed', async () => {
    const f = mock(res('a: é', 200, '"e1"'))
    expect(await a.load()).toEqual({ text: 'a: é', version: '"e1"' })
    const r = req(f)
    expect(r.method).toBe('GET')
    expect(r.url).toBe('https://s3.test/bk/dir/linkr.yaml')
    expect(r.cache).toBe('no-store')
    const auth = r.headers.get('Authorization') ?? ''
    expect(auth).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/\d{8}\/eu-west-1\/s3\/aws4_request, SignedHeaders=.+, Signature=[0-9a-f]{64}$/)
    expect(r.headers.get('x-amz-date')).toMatch(/^\d{8}T\d{6}Z$/)
    expect(r.headers.get('x-amz-content-sha256')).toBe(EMPTY_SHA)
    expect(auth).toMatch(/SignedHeaders=[^,]*x-amz-content-sha256/)
    expect(auth).not.toContain(SECRET)
  })
  it('PUT with If-Match on a known version after a signed HEAD; returns the new ETag', async () => {
    const f = mock(res(null, 200, '"e1"'), res(null, 200, '"e2"'))
    expect(await a.save('x', '"e1"')).toEqual({ version: '"e2"' })
    const h = req(f, 0)
    expect(h.method).toBe('HEAD')
    expect(h.headers.get('Authorization')).toMatch(/^AWS4-HMAC-SHA256 /)
    const r = req(f, 1)
    expect(r.method).toBe('PUT')
    expect(r.headers.get('x-amz-content-sha256')).toBe(X_SHA)
    expect(r.headers.get('If-Match')).toBe('"e1"')
    expect(r.headers.get('If-None-Match')).toBeNull()
    expect(await r.text()).toBe('x')
    expect(r.headers.get('Authorization')).toMatch(/SignedHeaders=[^,]*if-match/)
  })
  it('PUT with If-None-Match: * when creating', async () => {
    const f = mock(res(null, 200, '"e1"'))
    await a.save('x', null)
    expect(f).toHaveBeenCalledTimes(1)
    expect(req(f).method).toBe('PUT')
    expect(req(f).headers.get('If-None-Match')).toBe('*')
    expect(req(f).headers.get('If-Match')).toBeNull()
  })
  it('412 is conflict', async () => {
    mock(res(null, 200, '"e1"'), res('', 412))
    await expect(a.save('x', '"e1"')).rejects.toMatchObject({ code: 'conflict' })
  })
  it('HEAD pre-check: another ETag or a missing object is conflict, without a PUT', async () => {
    let f = mock(res(null, 200, '"e9"'))
    await expect(a.save('x', '"e1"')).rejects.toMatchObject({ code: 'conflict' })
    expect(f).toHaveBeenCalledTimes(1)
    f = mock(res(null, 404))
    await expect(a.save('x', '"e1"')).rejects.toMatchObject({ code: 'conflict' })
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('strips weak ETag prefixes (proxies add W/)', async () => {
    mock(res('a: 1', 200, 'W/"e1"'))
    expect((await a.load()).version).toBe('"e1"')
    const f = mock(res(null, 200, 'W/"e1"'), res(null, 200, 'W/"e2"'))
    expect(await a.save('x', '"e1"')).toEqual({ version: '"e2"' })
    expect(req(f, 1).headers.get('If-Match')).toBe('"e1"')
  })
  it('400 is auth (wrong region or addressing); 5xx stays network with the status', async () => {
    mock(res('', 400))
    await expect(a.load()).rejects.toMatchObject({ code: 'auth', message: expect.stringMatching(/region/) })
    mock(res('', 503))
    await expect(a.load()).rejects.toMatchObject({ code: 'network', message: 'The S3 endpoint returned an error (HTTP 503)' })
  })
  it('maps 403/401 to auth, 404 to not-found, fetch failure to network with the CORS hint', async () => {
    mock(res('', 403))
    await expect(a.load()).rejects.toMatchObject({ code: 'auth' })
    mock(res('', 401))
    await expect(a.save('x', null)).rejects.toMatchObject({ code: 'auth' })
    mock(res('', 404))
    await expect(a.load()).rejects.toMatchObject({ code: 'not-found' })
    mock(new TypeError('Failed to fetch'))
    await expect(a.load()).rejects.toMatchObject({ code: 'network', message: expect.stringContaining(CORS_HINT) })
  })
  it('a missing ETag (not exposed by CORS) is a network error with the hint', async () => {
    mock(res('a: 1', 200))
    await expect(a.load()).rejects.toMatchObject({ code: 'network', message: expect.stringContaining('ETag') })
  })
  it('peek: a signed HEAD returns the strong ETag without the body', async () => {
    const f = mock(res(null, 200, 'W/"e7"'))
    expect(await a.peek!()).toBe('"e7"')
    expect(req(f).method).toBe('HEAD')
    expect(req(f).headers.get('Authorization')).toMatch(/^AWS4-HMAC-SHA256 /)
    expect((f.mock.calls[0] as unknown[])[1]).toMatchObject({ signal: expect.any(AbortSignal) }) // gives up after 10 s
    mock(res('', 403))
    await expect(a.peek!()).rejects.toMatchObject({ code: 'auth', message: expect.not.stringContaining(SECRET) })
  })
  it('does not retry on 5xx', async () => {
    const f = mock(res('', 503))
    await expect(a.load()).rejects.toMatchObject({ code: 'network' })
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('never puts a secret in a thrown message', async () => {
    const msgs: string[] = []
    const make = [() => res('', 403), () => res('', 404), () => res('', 412), () => res('', 500), () => new TypeError(SECRET), () => res('x', 200)]
    for (const r of make) {
      mock(r())
      await a.save('x', '"e"').catch((e: Error) => msgs.push(e.message))
      mock(r())
      await a.load().catch((e: Error) => msgs.push(e.message))
    }
    expect(msgs.length).toBeGreaterThan(5)
    for (const m of msgs) {
      expect(m).not.toContain(SECRET)
      expect(m).not.toContain('AKIDEXAMPLE')
    }
  })
  it('bad or missing credentials are auth, without echoing them', async () => {
    const f = mock()
    await expect(s3Adapter(cfg, 'not-json-' + SECRET).load()).rejects.toMatchObject({ code: 'auth', message: expect.not.stringContaining(SECRET) })
    await expect(s3Adapter(cfg, '').load()).rejects.toMatchObject({ code: 'auth' })
    expect(f).not.toHaveBeenCalled()
  })
})

describe('transport safety', () => {
  it('rejects non-https endpoints before fetch', () => {
    const f = mock()
    expect(() => s3Adapter({ ...cfg, endpoint: 'http://s3.test' }, creds)).toThrow(/https/)
    expect(f).not.toHaveBeenCalled()
  })
  it('allows localhost http', () => {
    expect(() => s3Adapter({ ...cfg, endpoint: 'http://localhost:9000' }, creds)).not.toThrow()
    expect(() => s3Adapter({ ...cfg, endpoint: 'http://127.0.0.1:9000' }, creds)).not.toThrow()
  })
})
