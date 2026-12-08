// A stand-in S3 bucket for walkthroughs, inside the browser context: requests to https://s3.example.test never
// leave the machine. One object, conditional writes like S3 (If-Match / If-None-Match: 412), ETag exposed for CORS.
export const ENDPOINT = 'https://s3.example.test'

export async function mock(context) {
  let body = null
  let n = 0
  const etag = () => `"v${n}"`
  // "another device" saves: window.wtRemoteEdit(from, to) changes the stored text and its ETag
  await context.exposeBinding('wtRemoteEdit', (_, from, to) => {
    if (body === null || !body.includes(from)) throw new Error(`the stored object has no "${from}"`)
    body = body.replace(from, to)
    n++
  })
  await context.route(`${ENDPOINT}/**`, async (route) => {
    const req = route.request()
    const cors = {
      'Access-Control-Allow-Origin': (await req.headerValue('origin')) ?? '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, PUT',
      'Access-Control-Allow-Headers': (await req.headerValue('access-control-request-headers')) ?? '*',
      'Access-Control-Expose-Headers': 'ETag',
    }
    const h = req.headers()
    const reply = (status, text = '', more = {}) => route.fulfill({ status, body: text, headers: { ...cors, ...more } })
    if (req.method() === 'OPTIONS') return reply(204)
    if (req.method() === 'PUT') {
      if ((h['if-none-match'] === '*' && body !== null) || (h['if-match'] && h['if-match'] !== etag())) return reply(412)
      body = req.postData() ?? ''
      n++
      return reply(200, '', { ETag: etag() })
    }
    if (body === null) return reply(404, '<Error><Code>NoSuchKey</Code></Error>')
    return reply(200, req.method() === 'HEAD' ? '' : body, { ETag: etag(), 'Content-Type': 'application/yaml' })
  })
}
