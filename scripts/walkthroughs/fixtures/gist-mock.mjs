// A stand-in GitHub Gist API for walkthroughs, inside the browser context: requests to https://api.github.com never
// leave the machine. One gist, created by POST /gists, then read and patched.
export async function mock(context) {
  let text = ''
  let n = 0
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, PATCH', 'Access-Control-Allow-Headers': '*' }
  const gist = () => ({ id: 'a1b2c3d4e5f6', files: { 'linkr.yaml': { content: text } }, history: [{ version: `v${n}` }] })
  await context.route('https://api.github.com/**', async (route) => {
    const req = route.request()
    const reply = (status, body) => route.fulfill({ status, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (req.method() === 'POST' || req.method() === 'PATCH') {
      text = JSON.parse(req.postData() ?? '{}').files?.['linkr.yaml']?.content ?? text
      n++
      return reply(req.method() === 'POST' ? 201 : 200, gist())
    }
    return reply(200, gist())
  })
}
