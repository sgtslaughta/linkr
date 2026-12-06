import { describe, expect, it } from 'vitest'
import { explain, KIND_LABEL } from '../storage/connect'
import { CORS_HINT } from '../storage/s3'
import { StorageError, type SourceConfig } from '../storage/types'
import { emptyForm, toDraft, validate } from './sourceForm'

const SECRET = 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY'
const form = { ...emptyForm, kind: 's3' as const, endpoint: ' https://minio.lan:9000/ ', bucket: 'links', accessKeyId: 'AKID', token: SECRET }

describe('s3 source form', () => {
  it('has a label', () => expect(KIND_LABEL.s3).toBe('S3 / S3-compatible'))
  it('defaults key, region and path-style', () => {
    expect(emptyForm).toMatchObject({ s3Key: 'linkr.yaml', region: 'us-east-1', pathStyle: true })
  })
  it('requires endpoint (https or localhost), bucket and both keys', () => {
    const e = validate({ ...form, endpoint: 'http://minio.lan', bucket: '', accessKeyId: '', token: '' })
    expect(e.endpoint).toMatch(/https/)
    expect(e.bucket).toBeTruthy()
    expect(e.accessKeyId).toBeTruthy()
    expect(e.token).toBeTruthy()
    expect(validate({ ...form, endpoint: 'http://localhost:9000' }).endpoint).toBeFalsy()
    expect(Object.values(validate(form)).filter(Boolean)).toEqual([])
  })
  it('names the secret access key when it is missing', () => {
    expect(validate({ ...form, token: '' }).token).toMatch(/secret access key/)
  })
  it('rejects . and .. segments in the object key', () => {
    for (const k of ['a/../b.yaml', './linkr.yaml', 'a/.', '..']) expect(validate({ ...form, s3Key: k }).s3Key, k).toBeTruthy()
    expect(validate({ ...form, s3Key: 'a/.b/linkr.yaml' }).s3Key).toBeFalsy()
  })
  it('builds a config without secrets and packs both keys into the token', () => {
    const d = toDraft(form)
    expect(d.cfg).toMatchObject({ kind: 's3', endpoint: 'https://minio.lan:9000', bucket: 'links', key: 'linkr.yaml', region: 'us-east-1', pathStyle: true, name: 'S3 links' })
    expect(JSON.stringify(d.cfg)).not.toContain(SECRET)
    expect(JSON.stringify(d.cfg)).not.toContain('AKID')
    expect(JSON.parse(d.token!)).toEqual({ accessKeyId: 'AKID', secretAccessKey: SECRET })
  })
})

describe('explain for s3', () => {
  const cfg: SourceConfig = { id: 's', name: 'S', kind: 's3', endpoint: 'https://x', bucket: 'b', key: 'k', region: 'r', pathStyle: true }
  it('auth names the keys and the policy', () => {
    expect(explain(new StorageError('auth', 'Access denied'), cfg)).toMatch(/access key.*GetObject.*PutObject/s)
  })
  it('passes the server-error and region messages through', () => {
    expect(explain(new StorageError('network', 'The S3 endpoint returned an error (HTTP 503)'), cfg)).toBe('The S3 endpoint returned an error (HTTP 503). Linkr will retry.')
    expect(explain(new StorageError('auth', 'Bad request: check the region'), cfg)).toMatch(/region and the endpoint/)
  })
  it('network carries the CORS hint', () => {
    expect(explain(new StorageError('network', 'x'), cfg)).toContain(CORS_HINT)
  })
})
