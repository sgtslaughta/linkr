import { afterEach, expect, test, vi } from 'vitest'
import { bookmarkletSource } from './bookmarklet'

const APP = 'https://u.example/linkr/'
const code = (src: string) => decodeURIComponent(src.slice('javascript:'.length))

/** Fake Image: loads (or fails) on the next tick and records its src. */
function stubImage(result: 'load' | 'error' | 'never') {
  const srcs: string[] = []
  vi.stubGlobal('Image', class {
    onload?: () => void
    onerror?: () => void
    set src(v: string) {
      srcs.push(v)
      if (result !== 'never') setTimeout(() => (result === 'load' ? this.onload : this.onerror)?.())
    }
  })
  return srcs
}
function stubCanvas(dataUrl: string | Error) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage() {} } as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => {
    if (dataUrl instanceof Error) throw dataUrl
    return dataUrl
  })
}
async function run(): Promise<URLSearchParams> {
  const open = vi.fn<(u: string) => object>(() => ({}))
  vi.stubGlobal('open', open)
  new Function(code(bookmarkletSource(APP)))()
  await vi.waitFor(() => expect(open).toHaveBeenCalled())
  await new Promise((r) => setTimeout(r, 20))
  expect(open).toHaveBeenCalledTimes(1)
  const u = String(open.mock.calls[0][0])
  expect(u.startsWith(`${APP}#/add?`)).toBe(true)
  return new URLSearchParams(u.slice(u.indexOf('#/add?') + 6))
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  document.head.innerHTML = ''
})

test('is a javascript: URL holding valid code, small enough to bookmark', () => {
  const src = bookmarkletSource(APP)
  expect(src.startsWith('javascript:')).toBe(true)
  expect(() => new Function(code(src))).not.toThrow()
  expect(src.length).toBeLessThan(2048)
})

test('the app URL is embedded as a JSON string, never raw code', () => {
  const app = 'https://x.example/"+alert(1)+"/'
  expect(code(bookmarkletSource(app))).toContain(JSON.stringify(app))
})

test('opens the add route with the page details and a captured data: icon', async () => {
  document.head.innerHTML =
    '<meta name="description" content="D"><meta property="og:image" content="/img.png"><link rel="icon" href="/f.ico">'
  document.title = 'Page' // after innerHTML, which would drop the <title>
  const srcs = stubImage('load')
  stubCanvas('data:image/png;base64,iVBORw0KGgo=')
  const p = await run()
  expect(srcs).toEqual([new URL('/f.ico', location.href).href])
  expect(p.get('title')).toBe('Page')
  expect(p.get('desc')).toBe('D')
  expect(p.get('preview')).toBe(new URL('/img.png', location.href).href)
  expect(p.get('icon')).toBe('data:image/png;base64,iVBORw0KGgo=')
  expect(p.get('url')).toBe(location.href)
})

test('without a link rel=icon it loads /favicon.ico', async () => {
  const srcs = stubImage('load')
  stubCanvas('data:image/png;base64,AAAA')
  await run()
  expect(srcs).toEqual([new URL('/favicon.ico', location.href).href])
})

test('a tainted canvas passes the icon URL instead', async () => {
  document.head.innerHTML = '<link rel="icon" href="https://cdn.other.test/f.png">'
  stubImage('load')
  stubCanvas(new DOMException('tainted', 'SecurityError'))
  expect((await run()).get('icon')).toBe('https://cdn.other.test/f.png')
})

test('an oversized capture passes the icon URL instead', async () => {
  document.head.innerHTML = '<link rel="icon" href="/f.ico">'
  stubImage('load')
  stubCanvas('data:image/png;base64,' + 'A'.repeat(12_000))
  expect((await run()).get('icon')).toBe(new URL('/f.ico', location.href).href)
})

test('a failed load passes the icon URL', async () => {
  document.head.innerHTML = '<link rel="icon" href="/f.ico">'
  stubImage('error')
  expect((await run()).get('icon')).toBe(new URL('/f.ico', location.href).href)
})

test('an icon that never loads still opens Linkr', async () => {
  document.head.innerHTML = '<link rel="icon" href="/f.ico">'
  stubImage('never')
  vi.useFakeTimers()
  const open = vi.fn<(u: string) => object>(() => ({}))
  vi.stubGlobal('open', open)
  new Function(code(bookmarkletSource(APP)))()
  expect(open).not.toHaveBeenCalled()
  vi.advanceTimersByTime(3000)
  expect(open).toHaveBeenCalledTimes(1)
})

test('drops non-http images and caps title and description', async () => {
  document.head.innerHTML = `<meta name="description" content="${'d'.repeat(1500)}"><meta property="og:image" content="data:image/png;base64,AAAA"><link rel="icon" href="javascript:alert(1)">`
  document.title = 't'.repeat(400)
  const srcs = stubImage('error')
  const p = await run()
  expect(srcs).toEqual([new URL('/favicon.ico', location.href).href]) // the javascript: icon is never loaded
  expect(p.get('preview')).toBe('')
  expect(p.get('title')).toHaveLength(300)
  expect(p.get('desc')).toHaveLength(1000)
})
