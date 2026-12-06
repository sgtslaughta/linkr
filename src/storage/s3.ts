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

export function s3Adapter(t: S3Target, token: string): StorageAdapter {
  if (!secureHost(t.endpoint)) throw new StorageError('auth', 'S3 endpoint must use https')
  const url = s3Url(t)
  const call = async (method: 'GET' | 'PUT', headers: Record<string, string> = {}, body?: string): Promise<Response> => {
    const { accessKeyId, secretAccessKey } = unpack(token)
    // retries: 0 → one request per call; sync has its own retry
    const aws = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: t.region || S3_DEFAULTS.region, retries: 0 })
    let res: Response
    try {
      res = await fetch(await aws.sign(url, { method, headers, body, cache: 'no-store' }))
    } catch {
      throw new StorageError('network', `Could not reach the S3 endpoint. ${CORS_HINT}`)
    }
    if (res.ok) return res
    if (res.status === 401 || res.status === 403) throw new StorageError('auth', 'Access denied')
    if (res.status === 404) throw new StorageError('not-found', 'Not found')
    if (res.status === 409 || res.status === 412) throw new StorageError('conflict', 'Remote changed')
    throw new StorageError('network', `HTTP ${res.status}`)
  }
  const etag = (res: Response) => {
    const e = res.headers.get('ETag')
    if (!e) throw new StorageError('network', `No ETag in the response. ${CORS_HINT}`)
    return e
  }
  return {
    label: `S3 ${t.bucket}/${t.key}`,
    canWrite: true,
    async load() {
      const res = await call('GET')
      const version = etag(res)
      return { text: await res.text(), version }
    },
    async save(text, baseVersion) {
      const cond: Record<string, string> = baseVersion === null ? { 'If-None-Match': '*' } : { 'If-Match': baseVersion }
      const res = await call('PUT', { ...cond, 'Content-Type': 'application/yaml' }, text)
      return { version: etag(res) }
    },
  }
}
