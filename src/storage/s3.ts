import { AwsClient } from 'aws4fetch'
import { secureHost } from './gitlab'
import { StorageError, type StorageAdapter } from './types'

export interface S3Target {
  endpoint: string
  bucket: string
  /** Object path in the bucket. */
  key: string
  region: string
  /** true → https://host/bucket/key (MinIO, Ceph); false → https://bucket.host/key (AWS). */
  pathStyle: boolean
}

const PEEK_TIMEOUT_MS = 10_000

export const S3_DEFAULTS = { key: 'linkr.yaml', region: 'us-east-1', pathStyle: true }

export const CORS_HINT = "Check the bucket's CORS: allow GET, PUT, HEAD from this site's origin, and expose the ETag header."

/** Both keys in the one device-stored token slot, so they are kept, encrypted and removed like any token. */
export const packS3Creds = (accessKeyId: string, secretAccessKey: string) => JSON.stringify({ accessKeyId, secretAccessKey })

function unpack(token: string): { accessKeyId: string; secretAccessKey: string } {
  try {
    const c = JSON.parse(token)
    if (typeof c?.accessKeyId === 'string' && c.accessKeyId && typeof c.secretAccessKey === 'string' && c.secretAccessKey) return c
  } catch {
    // fall through: never echo the token
  }
  throw new StorageError('auth', 'Missing S3 access keys')
}

export function s3Url(t: Pick<S3Target, 'endpoint' | 'bucket' | 'key' | 'pathStyle'>): string {
  const u = new URL(t.endpoint)
  const key = t.key.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/')
  const base = u.pathname.replace(/\/+$/, '')
  if (t.pathStyle) u.pathname = `${base}/${encodeURIComponent(t.bucket)}/${key}`
  else {
    u.hostname = `${t.bucket}.${u.hostname}`
    u.pathname = `${base}/${key}`
  }
  return u.toString()
}

const sha256 = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('')

/** Proxies (e.g. nginx gzip) weaken ETags to W/"…"; If-Match compares strongly, so keep the strong form. */
const strong = (e: string) => e.replace(/^W\//, '')

/** Write-permission check: 'allowed' (412: a write would be accepted, nothing written) or 'ignored' (the store wrote). */
export type WriteCheck = 'allowed' | 'ignored' | 'unsure'
export type S3Adapter = StorageAdapter & { checkWrite(text: string, version: string): Promise<WriteCheck> }

/** An If-Match no object ever has: a store that honours conditions answers 412 without writing. */
const NEVER = '"linkr-write-check-never-matches"'

export function s3Adapter(t: S3Target, token: string): S3Adapter {
  if (!secureHost(t.endpoint)) throw new StorageError('auth', 'S3 endpoint must use https')
  const url = s3Url(t)
  const call = async (method: 'GET' | 'HEAD' | 'PUT', headers: Record<string, string> = {}, body?: string, signal?: AbortSignal): Promise<Response> => {
    const { accessKeyId, secretAccessKey } = unpack(token)
    const aws = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: t.region || S3_DEFAULTS.region })
    let res: Response
    try {
      // signed payload hash, not UNSIGNED-PAYLOAD: the body is covered by the signature
      const signed = await aws.sign(url, { method, headers: { ...headers, 'x-amz-content-sha256': await sha256(body ?? '') }, body, cache: 'no-store' })
      res = await (signal ? fetch(signed, { signal }) : fetch(signed))
    } catch {
      throw new StorageError('network', `Could not reach the S3 endpoint. ${CORS_HINT}`)
    }
    if (res.ok) return res
    if (res.status === 400) throw new StorageError('auth', 'Bad request: check the region and the endpoint/path-style setting')
    if (res.status === 401 || res.status === 403) throw new StorageError('auth', 'Access denied')
    if (res.status === 404) throw new StorageError('not-found', 'Not found')
    if (res.status === 409 || res.status === 412) throw new StorageError('conflict', 'Remote changed', res.status)
    // 5xx and the rest stay 'network' so sync retries them
    throw new StorageError('network', `The S3 endpoint returned an error (HTTP ${res.status})`)
  }
  const etag = (res: Response) => {
    const e = res.headers.get('ETag')
    if (!e) throw new StorageError('network', `No ETag in the response. ${CORS_HINT}`)
    return strong(e)
  }
  return {
    label: `S3 ${t.bucket}/${t.key}`,
    /**
     * PUT the bytes read at `version` with an If-Match that can't match: permission is checked before the condition.
     * HEAD first: if the object moved on since the read, nothing is sent (a store that ignores If-Match would write).
     */
    async checkWrite(text, version) {
      if (etag(await call('HEAD')) !== strong(version)) throw new StorageError('conflict', 'Remote changed')
      try {
        await call('PUT', { 'If-Match': NEVER, 'Content-Type': 'application/yaml' }, text)
        return 'ignored'
      } catch (e) {
        // only 412 is the condition failing after the permission check; 409 (a conflicting operation) says nothing
        if (e instanceof StorageError && e.code === 'conflict') return e.status === 412 ? 'allowed' : 'unsure'
        throw e
      }
    },
    canWrite: true,
    async load() {
      const res = await call('GET')
      const version = etag(res)
      return { text: await res.text(), version }
    },
    // a change check gives up on a stalled endpoint (VPN drop) instead of hanging
    peek: async () => etag(await call('HEAD', {}, undefined, AbortSignal.timeout(PEEK_TIMEOUT_MS))),
    async save(text, baseVersion) {
      if (baseVersion !== null) {
        // Guard for stores that ignore If-Match (older MinIO/Ceph): catches a stale device, not the last-moment race.
        const head = await call('HEAD').catch((e: unknown) => {
          if (e instanceof StorageError && e.code === 'not-found') throw new StorageError('conflict', 'Remote changed')
          throw e
        })
        if (etag(head) !== strong(baseVersion)) throw new StorageError('conflict', 'Remote changed')
      }
      const cond: Record<string, string> = baseVersion === null ? { 'If-None-Match': '*' } : { 'If-Match': strong(baseVersion) }
      const res = await call('PUT', { ...cond, 'Content-Type': 'application/yaml' }, text)
      return { version: etag(res) }
    },
  }
}
